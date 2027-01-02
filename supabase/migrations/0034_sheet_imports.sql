-- Google Sheet lead imports: a client links a shared sheet (for example the one Meta lead ads write into) and new rows become leads.
create table if not exists sheet_imports (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  name text not null,
  csv_url text not null,
  kind text not null default 'meta' check (kind in ('meta','other')),
  rows_done integer not null default 0,
  last_synced_at timestamptz,
  last_imported integer not null default 0,
  last_error text,
  active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists sheet_imports_org_idx on sheet_imports(org_id);
alter table sheet_imports enable row level security;
