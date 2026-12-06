-- Agent training: what a partner teaches Riya for one project, in plain words.
-- One row per (organisation, project): two partners selling the same project can train her differently.
create table agent_training (
  org_id uuid not null references organizations (id) on delete cascade,
  project_id uuid not null references projects (id) on delete cascade,
  intro_line text check (char_length(intro_line) <= 300),
  tone_notes text check (char_length(tone_notes) <= 600),
  dos text check (char_length(dos) <= 900),
  donts text check (char_length(donts) <= 900),
  pricing_reply text check (char_length(pricing_reply) <= 600),
  handover_line text check (char_length(handover_line) <= 600),
  meeting_options text not null default 'a Google Meet or a phone call' check (char_length(meeting_options) <= 80),
  hours_start smallint not null default 10 check (hours_start between 0 and 23),
  hours_end smallint not null default 19 check (hours_end between 1 and 24),
  cutoff_minutes smallint not null default 1050 check (cutoff_minutes between 0 and 1439), -- after this time of day, offer tomorrow (1050 = 5:30 PM)
  examples jsonb not null default '[]'::jsonb check (jsonb_typeof(examples) = 'array' and jsonb_array_length(examples) <= 8),
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now(),
  primary key (org_id, project_id),
  check (hours_end > hours_start)
);

alter table agent_training enable row level security;

-- Partner admins manage their own organisation's training for projects assigned to it; super admins manage all.
create policy agent_training_select on agent_training for select to authenticated
  using (is_super_admin() or is_org_admin(org_id));
create policy agent_training_write on agent_training for all to authenticated
  using (is_super_admin() or (is_org_admin(org_id) and project_assigned_to_org(project_id, org_id)))
  with check (is_super_admin() or (is_org_admin(org_id) and project_assigned_to_org(project_id, org_id)));

grant select, insert, update, delete on agent_training to authenticated;
