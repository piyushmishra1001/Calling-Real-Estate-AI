-- Closer role, approved plans, closing requests and nightly training proposals. Additive only: nothing existing is changed or removed.

-- "validator" (today's behaviour) stays the default. A closer may offer only the plans saved here: [{name, price, description}], price being the exact words to say.
alter table agent_training
  add column if not exists agent_role text not null default 'validator' check (agent_role in ('validator', 'closer')),
  add column if not exists closer_plans jsonb not null default '[]'::jsonb
    check (jsonb_typeof(closer_plans) = 'array' and jsonb_array_length(closer_plans) <= 3);

-- One row per call in which the customer agreed to a plan. Written only by the server; "requested" never means paid.
create table if not exists closing_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  project_id uuid not null references projects (id) on delete cascade,
  lead_id uuid not null references leads (id) on delete cascade,
  call_id uuid not null unique references calls (id) on delete cascade,
  plan_name text not null check (char_length(plan_name) <= 40),
  plan_price text not null check (char_length(plan_price) <= 80), -- copied from the saved plan, never from the call
  status text not null default 'requested' check (status in ('requested', 'link_created', 'link_sent')),
  provider text,
  provider_link_id text,
  link_url text,
  created_at timestamptz not null default now()
);
create index if not exists closing_requests_org_idx on closing_requests (org_id, created_at desc);
alter table closing_requests enable row level security;
create policy closing_requests_select on closing_requests for select to authenticated
  using (is_super_admin() or is_org_admin(org_id));
grant select on closing_requests to authenticated;

-- Better wording found by the nightly practice run. The account owner applies or undoes it on the training page; nothing applies itself.
create table if not exists training_proposals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  project_id uuid not null references projects (id) on delete cascade,
  old_wording jsonb not null check (jsonb_typeof(old_wording) = 'object'),
  new_wording jsonb not null check (jsonb_typeof(new_wording) = 'object'),
  scores jsonb not null default '{}'::jsonb check (jsonb_typeof(scores) = 'object'),
  status text not null default 'proposed' check (status in ('proposed', 'applied', 'undone')),
  created_at timestamptz not null default now(),
  decided_by uuid references auth.users (id),
  decided_at timestamptz
);
create index if not exists training_proposals_project_idx on training_proposals (org_id, project_id, created_at desc);
alter table training_proposals enable row level security;
-- Same people as agent_training.
create policy training_proposals_select on training_proposals for select to authenticated
  using (is_super_admin() or is_org_admin(org_id));
create policy training_proposals_write on training_proposals for all to authenticated
  using (is_super_admin() or (is_org_admin(org_id) and project_assigned_to_org(project_id, org_id)))
  with check (is_super_admin() or (is_org_admin(org_id) and project_assigned_to_org(project_id, org_id)));
grant select, insert, update, delete on training_proposals to authenticated;
