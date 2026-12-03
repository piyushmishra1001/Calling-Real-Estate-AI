-- Brochure upload: private storage bucket plus a controlled way for a partner admin to publish
-- facts that the server has already checked against the brochure text.

do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('brochures', 'brochures', false) on conflict (id) do nothing;
  end if;
end $$;

alter table project_kb_versions
  add column if not exists held_back jsonb not null default '{}',
  add column if not exists auto_published boolean not null default false;

-- Publishes a new approved version for a project that is assigned to the caller's organisation (or any project for the
-- Super Admin). The reviewer is always the caller; the previous approved version is superseded in the same step.
create or replace function publish_verified_kb(p_project uuid, p_facts jsonb, p_faqs jsonb, p_source text, p_held jsonb)
  returns uuid
  language plpgsql security definer set search_path = public as $$
declare
  v_org uuid;
  v_id uuid;
  v_next integer;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not is_super_admin() then
    v_org := my_org_id();
    if v_org is null or not is_org_admin(v_org) or not project_assigned_to_org(p_project, v_org) then
      raise exception 'not allowed';
    end if;
  end if;
  if p_facts is null or p_facts = '{}'::jsonb then raise exception 'no verified facts'; end if;

  select coalesce(max(version), 0) + 1 into v_next from project_kb_versions where project_id = p_project;
  update project_kb_versions set status = 'superseded' where project_id = p_project and status = 'approved';
  insert into project_kb_versions (project_id, version, facts, faqs, status, source_document, extracted_at, reviewed_by, reviewed_at, held_back, auto_published)
  values (p_project, v_next, p_facts, coalesce(p_faqs, '[]'::jsonb), 'approved', p_source, now(), auth.uid(), now(), coalesce(p_held, '{}'::jsonb), true)
  returning id into v_id;
  insert into audit_logs (actor_id, action, entity, entity_id, payload)
  values (auth.uid(), 'kb.auto_publish', 'project_kb_versions', v_id::text, jsonb_build_object('project_id', p_project, 'version', v_next, 'source', p_source));
  return v_id;
end $$;

revoke all on function publish_verified_kb(uuid, jsonb, jsonb, text, jsonb) from public, anon;
grant execute on function publish_verified_kb(uuid, jsonb, jsonb, text, jsonb) to authenticated;
