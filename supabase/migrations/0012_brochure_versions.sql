-- Brochure reading without a language model: every upload becomes a new version automatically, with a record of what
-- changed, what was left out and why. An unchanged brochure creates nothing. Any earlier version can be restored.

alter table project_kb_versions
  add column if not exists content_hash text,
  add column if not exists change_summary jsonb not null default '{}',
  add column if not exists notes jsonb not null default '{}';

drop function if exists publish_verified_kb(uuid, jsonb, jsonb, text, jsonb);

create or replace function kb_can_publish(p_project uuid) returns boolean
  language plpgsql stable security definer set search_path = public as $$
declare v_org uuid;
begin
  if auth.uid() is null then return false; end if;
  if is_super_admin() then return true; end if;
  v_org := my_org_id();
  return v_org is not null and is_org_admin(v_org) and project_assigned_to_org(p_project, v_org);
end $$;

-- Publishes the facts read from a brochure. Returns the new version, or the live one if the brochure has not changed.
create or replace function publish_brochure_kb(p_project uuid, p_facts jsonb, p_source text, p_hash text, p_held jsonb, p_notes jsonb, p_changes jsonb)
  returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_next integer; v_live record;
begin
  if not kb_can_publish(p_project) then raise exception 'not allowed'; end if;
  if p_facts is null or p_facts = '{}'::jsonb then raise exception 'no verified facts'; end if;

  select id, content_hash into v_live from project_kb_versions where project_id = p_project and status = 'approved' order by version desc limit 1;
  if v_live.id is not null and v_live.content_hash is not null and v_live.content_hash = p_hash then return v_live.id; end if;

  select coalesce(max(version), 0) + 1 into v_next from project_kb_versions where project_id = p_project;
  update project_kb_versions set status = 'superseded' where project_id = p_project and status = 'approved';
  insert into project_kb_versions (project_id, version, facts, faqs, status, source_document, extracted_at, reviewed_by, reviewed_at, held_back, auto_published, content_hash, change_summary, notes)
  values (p_project, v_next, p_facts, '[]'::jsonb, 'approved', p_source, now(), auth.uid(), now(), coalesce(p_held, '{}'::jsonb), true, p_hash, coalesce(p_changes, '{}'::jsonb), coalesce(p_notes, '{}'::jsonb))
  returning id into v_id;
  insert into audit_logs (actor_id, action, entity, entity_id, payload)
  values (auth.uid(), 'kb.auto_publish', 'project_kb_versions', v_id::text, jsonb_build_object('project_id', p_project, 'version', v_next, 'source', p_source));
  return v_id;
end $$;

-- Brings an earlier version back as a new version, so history stays in order.
create or replace function restore_kb_version(p_version uuid) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_old record; v_id uuid; v_next integer;
begin
  select * into v_old from project_kb_versions where id = p_version;
  if v_old.id is null or not kb_can_publish(v_old.project_id) then raise exception 'not allowed'; end if;
  select coalesce(max(version), 0) + 1 into v_next from project_kb_versions where project_id = v_old.project_id;
  update project_kb_versions set status = 'superseded' where project_id = v_old.project_id and status = 'approved';
  insert into project_kb_versions (project_id, version, facts, faqs, status, source_document, extracted_at, reviewed_by, reviewed_at, held_back, auto_published, content_hash, change_summary, notes)
  values (v_old.project_id, v_next, v_old.facts, v_old.faqs, 'approved', 'restored from version ' || v_old.version, now(), auth.uid(), now(), v_old.held_back, true, v_old.content_hash, '{}'::jsonb, v_old.notes)
  returning id into v_id;
  insert into audit_logs (actor_id, action, entity, entity_id, payload)
  values (auth.uid(), 'kb.restore', 'project_kb_versions', v_id::text, jsonb_build_object('project_id', v_old.project_id, 'restored_version', v_old.version));
  return v_id;
end $$;

revoke all on function kb_can_publish(uuid) from public, anon;
revoke all on function publish_brochure_kb(uuid, jsonb, text, text, jsonb, jsonb, jsonb) from public, anon;
revoke all on function restore_kb_version(uuid) from public, anon;
grant execute on function kb_can_publish(uuid) to authenticated;
grant execute on function publish_brochure_kb(uuid, jsonb, text, text, jsonb, jsonb, jsonb) to authenticated;
grant execute on function restore_kb_version(uuid) to authenticated;
