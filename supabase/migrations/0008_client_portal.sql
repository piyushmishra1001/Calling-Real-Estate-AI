-- Client portal and white label. Run AFTER 0007.
--
-- Model: a partner organisation (for example a BPO) can invite its own customers as read-only
-- "client_viewer" users and give each one access to specific projects only. A client viewer has NO
-- row-level policies on the working tables (leads, calls, visits, activities). They can only read
-- three purpose-built views that expose a limited set of columns for the projects granted to them,
-- so internal notes, assignments, costs and other clients' data are unreachable by construction.

-- ---------------------------------------------------------------- invitations
alter table invitations drop constraint if exists invitations_role_check;
alter table invitations add constraint invitations_role_check
  check (role in ('partner_admin', 'partner_employee', 'client_viewer'));
alter table invitations add column if not exists project_ids uuid[] not null default '{}';

-- ---------------------------------------------------------------- who can see which project
create table client_project_access (
  user_id uuid not null references profiles (id) on delete cascade,
  project_id uuid not null references projects (id) on delete cascade,
  org_id uuid not null references organizations (id) on delete cascade,
  granted_by uuid references profiles (id),
  created_at timestamptz not null default now(),
  primary key (user_id, project_id)
);
alter table client_project_access enable row level security;

create policy cpa_select on client_project_access for select to authenticated
  using (is_super_admin() or is_org_admin(org_id) or user_id = auth.uid());
create policy cpa_write on client_project_access for all to authenticated
  using (is_org_admin(org_id))
  with check (is_org_admin(org_id) and project_assigned_to_org(project_id, org_id));

-- Working-table policies treat any member of an organisation as staff. A client viewer is not staff.
create or replace function has_org_access(org uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from profiles p join organizations o on o.id = p.org_id
    where p.id = auth.uid() and p.is_active and p.org_id = org and o.status = 'active'
      and p.role <> 'client_viewer'
  )
$$;

create function client_can_see_project(proj uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from client_project_access c
    join profiles p on p.id = c.user_id and p.org_id = c.org_id
    join organizations o on o.id = p.org_id
    where c.user_id = auth.uid() and c.project_id = proj
      and p.is_active and p.role = 'client_viewer' and o.status = 'active'
  )
$$;

-- New users: copy the project grants from the invitation (only projects assigned to that organisation).
create or replace function handle_new_user() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  inv invitations;
begin
  select * into inv
  from invitations
  where lower(email) = lower(new.email) and accepted_at is null and expires_at > now()
  order by created_at desc
  limit 1;

  if inv.id is null then return new; end if;
  if not exists (select 1 from organizations o where o.id = inv.org_id and o.status = 'active') then return new; end if;

  insert into profiles (id, org_id, role, email, full_name)
  values (new.id, inv.org_id, inv.role, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;

  if inv.role = 'client_viewer' then
    insert into client_project_access (user_id, project_id, org_id, granted_by)
    select new.id, pid, inv.org_id, inv.invited_by
    from unnest(inv.project_ids) as pid
    where exists (select 1 from project_assignments a where a.project_id = pid and a.org_id = inv.org_id)
    on conflict do nothing;
  end if;

  update invitations set accepted_at = now() where id = inv.id;
  return new;
end $$;

-- Client viewers do not use up paid staff seats.
create or replace function trg_seat_limit() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  seats_allowed integer;
  seats_used integer;
begin
  if new.org_id is null or not new.is_active or new.role = 'client_viewer' then return new; end if;
  select seats into seats_allowed from org_entitlements where org_id = new.org_id;
  select count(*) into seats_used from profiles
    where org_id = new.org_id and is_active and id <> new.id and role <> 'client_viewer';
  if seats_allowed is not null and seats_used >= seats_allowed then
    raise exception 'seat limit reached for this plan';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- the only things a client can read
create view client_projects with (security_invoker = false) as
  select p.id, p.name, p.location
  from projects p
  where client_can_see_project(p.id);

create view client_leads with (security_invoker = false) as
  select l.id, l.project_id, l.name, l.phone, l.email, l.source, l.enquiry_type,
         l.preferred_config, l.preferred_location, l.purchase_timeline,
         l.status, l.last_interaction_at, l.next_follow_up_at, l.created_at
  from leads l
  where client_can_see_project(l.project_id) and l.org_id = my_org_id();

-- One feed per lead: status changes, AI calls (outcome only, no transcript or cost) and visits.
-- Internal notes, assignments and edits are never included.
create view client_timeline with (security_invoker = false) as
  select a.lead_id, l.project_id, a.created_at as at, a.kind,
         a.from_status::text as from_status, a.to_status::text as to_status, null::text as detail
  from lead_activities a join leads l on l.id = a.lead_id
  where a.kind in ('status_change', 'ai_call')
    and client_can_see_project(l.project_id) and l.org_id = my_org_id()
  union all
  select c.lead_id, c.project_id, c.started_at, 'call', null, null,
         case when c.connected then 'Connected, ' || c.duration_seconds || ' seconds' else 'Not connected' end
  from calls c
  where client_can_see_project(c.project_id) and c.org_id = my_org_id()
  union all
  select v.lead_id, v.project_id, coalesce(v.scheduled_at, v.created_at), 'site_visit', null, null, v.status::text
  from site_visits v
  where client_can_see_project(v.project_id) and v.org_id = my_org_id();

revoke all on client_projects, client_leads, client_timeline from anon, public;
grant select on client_projects, client_leads, client_timeline to authenticated;

-- ---------------------------------------------------------------- white label
alter table organizations
  add column if not exists white_label_enabled boolean not null default false,
  add column if not exists brand_name text,
  add column if not exists brand_color text check (brand_color is null or brand_color ~ '^#[0-9a-fA-F]{6}$'),
  add column if not exists brand_logo_url text check (brand_logo_url is null or brand_logo_url ~ '^https://'),
  add column if not exists hide_powered_by boolean not null default false;

-- Branding is a paid feature that the Super Admin switches on per organisation. After that the
-- organisation's own admin can edit the look. Nothing else on the organisation row is writable this way.
create function set_org_brand(p_org uuid, p_name text, p_color text, p_logo text) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if not (is_super_admin() or (is_org_admin(p_org) and exists (
        select 1 from organizations o where o.id = p_org and o.white_label_enabled))) then
    raise exception 'not allowed';
  end if;
  update organizations
  set brand_name = nullif(btrim(p_name), ''), brand_color = nullif(btrim(p_color), ''), brand_logo_url = nullif(btrim(p_logo), '')
  where id = p_org;
end $$;
revoke all on function set_org_brand(uuid, text, text, text) from public, anon;
grant execute on function set_org_brand(uuid, text, text, text) to authenticated;
