begin;

do $$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'materials'
      and column_name = 'quantity_type'
  ) then
    alter table public.materials
      add column quantity_type text not null default 'integer'
        check (quantity_type in ('integer', 'decimal'));

    update public.materials
    set quantity_type = 'decimal'
    where lower(trim(unit)) in ('m', 'meter', 'meters', '미터', 'cm', 'mm', 'km', 'kg', 'g', 'l', 'ml', '리터');
  end if;
end;
$$;

create index if not exists projects_active_event_date_idx
  on public.projects (event_date, updated_at desc)
  where deleted_at is null;

create index if not exists projects_active_contact_name_idx
  on public.projects (lower(contact_name), updated_at desc)
  where deleted_at is null and contact_name is not null;

create extension if not exists pg_trgm;

do $$
declare
  trgm_schema text;
begin
  select namespace.nspname
    into trgm_schema
    from pg_extension as extension
    join pg_namespace as namespace on namespace.oid = extension.extnamespace
    where extension.extname = 'pg_trgm';

  execute format(
    'create index if not exists projects_active_name_trgm_idx on public.projects using gin (name %I.gin_trgm_ops) where deleted_at is null',
    trgm_schema
  );
  execute format(
    'create index if not exists projects_active_venue_trgm_idx on public.projects using gin (venue %I.gin_trgm_ops) where deleted_at is null and venue is not null',
    trgm_schema
  );
  execute format(
    'create index if not exists projects_active_contact_trgm_idx on public.projects using gin (contact_name %I.gin_trgm_ops) where deleted_at is null and contact_name is not null',
    trgm_schema
  );
end;
$$;

create table if not exists public.project_history (
  id bigint generated always as identity primary key,
  project_id uuid not null,
  changed_by uuid references auth.users(id) on delete set null,
  changed_by_email text,
  changed_at timestamptz not null default now(),
  changed_fields text[] not null default '{}'::text[],
  before_data jsonb,
  after_data jsonb not null
);

create index if not exists project_history_project_changed_at_idx
  on public.project_history (project_id, changed_at desc);

alter table public.project_history enable row level security;
revoke all on public.project_history from public, anon, authenticated;
grant select on public.project_history to authenticated;

drop policy if exists "Admins can read project history" on public.project_history;
create policy "Admins can read project history"
  on public.project_history for select
  to authenticated
  using (public.is_app_admin());

create or replace function public.record_project_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  before_record jsonb;
  after_record jsonb;
  changed_keys text[];
begin
  after_record := to_jsonb(new);
  if tg_op = 'INSERT' then
    before_record := null;
    select coalesce(array_agg(key order by key), '{}'::text[])
      into changed_keys
      from jsonb_object_keys(after_record) as keys(key)
      where key not in ('id', 'version', 'created_at', 'updated_at');
  else
    before_record := to_jsonb(old);
    select coalesce(array_agg(key order by key), '{}'::text[])
      into changed_keys
      from jsonb_object_keys(after_record) as keys(key)
      where key not in ('id', 'version', 'created_at', 'updated_at')
        and (before_record -> key) is distinct from (after_record -> key);
    if cardinality(changed_keys) = 0 then
      return new;
    end if;
  end if;

  insert into public.project_history (
    project_id,
    changed_by,
    changed_by_email,
    changed_fields,
    before_data,
    after_data
  )
  values (
    new.id,
    auth.uid(),
    nullif(auth.jwt() ->> 'email', ''),
    changed_keys,
    before_record,
    after_record
  );
  return new;
end;
$$;

revoke all on function public.record_project_history() from public, anon, authenticated;

drop trigger if exists projects_record_history on public.projects;
create trigger projects_record_history
  after insert or update on public.projects
  for each row execute function public.record_project_history();

create or replace function public.export_backup()
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  backup jsonb;
begin
  if not public.is_app_admin() then
    raise exception 'Administrator role required'
      using errcode = '42501';
  end if;

  if (select count(*) from public.projects) > 10000
    or (select count(*) from public.materials) > 10000
  then
    raise exception 'Backup exceeds the supported record limit'
      using errcode = '22023';
  end if;

  select jsonb_build_object(
    'format', 'ledwallcalculator-backup',
    'schemaVersion', 1,
    'exportedAt', now(),
    'projects', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', project.id,
        'name', project.name,
        'venue', project.venue,
        'event_date', project.event_date,
        'contact_name', project.contact_name,
        'wall_width', project.wall_width,
        'wall_height', project.wall_height,
        'panel_type', project.panel_type,
        'materials', project.materials,
        'created_at', project.created_at,
        'updated_at', project.updated_at,
        'version', project.version,
        'deleted_at', project.deleted_at,
        'deleted_by', project.deleted_by
      ) order by project.id)
      from public.projects as project
    ), '[]'::jsonb),
    'materials', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', material.id,
        'name', material.name,
        'category', material.category,
        'unit', material.unit,
        'notes', material.notes,
        'quantity_type', material.quantity_type,
        'created_at', material.created_at
      ) order by material.id)
      from public.materials as material
    ), '[]'::jsonb)
  )
  into backup;

  if jsonb_array_length(backup -> 'projects') > 10000
    or jsonb_array_length(backup -> 'materials') > 10000
    or octet_length(backup::text) > 10485760
  then
    raise exception 'Backup exceeds the supported size or record limit'
      using errcode = '22023';
  end if;

  return backup;
end;
$$;

create or replace function public.restore_backup(p_backup jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  restored_projects integer;
  restored_materials integer;
begin
  if not public.is_app_admin() then
    raise exception 'Administrator role required'
      using errcode = '42501';
  end if;

  if jsonb_typeof(p_backup) <> 'object'
    or (p_backup ->> 'format') is distinct from 'ledwallcalculator-backup'
    or (p_backup -> 'schemaVersion') is distinct from '1'::jsonb
    or jsonb_typeof(p_backup -> 'projects') is distinct from 'array'
    or jsonb_typeof(p_backup -> 'materials') is distinct from 'array'
  then
    raise exception 'Invalid backup format'
      using errcode = '22023';
  end if;

  if jsonb_array_length(p_backup -> 'projects') > 10000
    or jsonb_array_length(p_backup -> 'materials') > 10000
    or octet_length(p_backup::text) > 10485760
  then
    raise exception 'Backup exceeds the supported size or record limit'
      using errcode = '22023';
  end if;

  insert into public.materials (id, name, category, unit, notes, quantity_type, created_at)
  select
    id,
    name,
    category,
    unit,
    notes,
    coalesce(
      quantity_type,
      case
        when lower(trim(unit)) in ('m', 'meter', 'meters', '미터', 'cm', 'mm', 'km', 'kg', 'g', 'l', 'ml', '리터')
          then 'decimal'
        else 'integer'
      end
    ),
    coalesce(created_at, now())
  from jsonb_to_recordset(p_backup -> 'materials') as material(
    id uuid,
    name text,
    category text,
    unit text,
    notes text,
    quantity_type text,
    created_at timestamptz
  )
  on conflict (id) do update
  set name = excluded.name,
      category = excluded.category,
      unit = excluded.unit,
      notes = excluded.notes,
      quantity_type = excluded.quantity_type;
  get diagnostics restored_materials = row_count;

  insert into public.projects (
    id,
    name,
    venue,
    event_date,
    contact_name,
    wall_width,
    wall_height,
    panel_type,
    materials,
    created_at,
    deleted_at,
    deleted_by
  )
  select
    id,
    name,
    venue,
    event_date,
    contact_name,
    wall_width,
    wall_height,
    panel_type,
    coalesce(materials, '[]'::jsonb),
    coalesce(created_at, now()),
    deleted_at,
    deleted_by
  from jsonb_to_recordset(p_backup -> 'projects') as project(
    id uuid,
    name text,
    venue text,
    event_date date,
    contact_name text,
    wall_width numeric,
    wall_height numeric,
    panel_type text,
    materials jsonb,
    created_at timestamptz,
    deleted_at timestamptz,
    deleted_by uuid
  )
  on conflict (id) do update
  set name = excluded.name,
      venue = excluded.venue,
      event_date = excluded.event_date,
      contact_name = excluded.contact_name,
      wall_width = excluded.wall_width,
      wall_height = excluded.wall_height,
      panel_type = excluded.panel_type,
      materials = excluded.materials,
      deleted_at = excluded.deleted_at,
      deleted_by = excluded.deleted_by;
  get diagnostics restored_projects = row_count;

  return jsonb_build_object(
    'projects', restored_projects,
    'materials', restored_materials
  );
end;
$$;

commit;
