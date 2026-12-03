begin;

alter table public.projects
  add column if not exists technical_settings jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.projects'::regclass
      and conname = 'projects_technical_settings_object'
  ) then
    alter table public.projects
      add constraint projects_technical_settings_object
      check (jsonb_typeof(technical_settings) = 'object');
  end if;
end;
$$;

create table if not exists public.controller_models (
  id uuid primary key default gen_random_uuid(),
  manufacturer text not null check (length(trim(manufacturer)) between 1 and 80),
  model_name text not null check (length(trim(model_name)) between 1 and 80),
  port_count integer not null check (port_count between 1 and 256),
  port_max_pixels bigint not null check (port_max_pixels between 1 and 2147483647),
  port_max_width integer not null check (port_max_width > 0),
  port_max_height integer not null check (port_max_height > 0),
  total_pixels bigint not null check (total_pixels between 1 and 2147483647),
  notes text check (notes is null or length(notes) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (manufacturer, model_name)
);

create index if not exists controller_models_name_idx
  on public.controller_models (lower(manufacturer), lower(model_name));

alter table public.controller_models enable row level security;
revoke all on public.controller_models from public, anon, authenticated;
grant select, insert, update, delete on public.controller_models to authenticated;

drop policy if exists "Authenticated users can read controller models" on public.controller_models;
create policy "Authenticated users can read controller models"
  on public.controller_models for select
  to authenticated
  using (true);

drop policy if exists "Admins can add controller models" on public.controller_models;
create policy "Admins can add controller models"
  on public.controller_models for insert
  to authenticated
  with check (public.is_app_admin());

drop policy if exists "Admins can edit controller models" on public.controller_models;
create policy "Admins can edit controller models"
  on public.controller_models for update
  to authenticated
  using (public.is_app_admin())
  with check (public.is_app_admin());

drop policy if exists "Admins can delete controller models" on public.controller_models;
create policy "Admins can delete controller models"
  on public.controller_models for delete
  to authenticated
  using (public.is_app_admin());

create or replace function public.set_controller_model_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists controller_models_set_updated_at on public.controller_models;
create trigger controller_models_set_updated_at
  before update on public.controller_models
  for each row execute function public.set_controller_model_updated_at();

revoke all on function public.set_controller_model_updated_at() from public, anon, authenticated;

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
    or (select count(*) from public.controller_models) > 10000
  then
    raise exception 'Backup exceeds the supported record limit'
      using errcode = '22023';
  end if;

  select jsonb_build_object(
    'format', 'ledwallcalculator-backup',
    'schemaVersion', 2,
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
        'technical_settings', project.technical_settings,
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
    ), '[]'::jsonb),
    'controllerModels', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', model.id,
        'manufacturer', model.manufacturer,
        'model_name', model.model_name,
        'port_count', model.port_count,
        'port_max_pixels', model.port_max_pixels,
        'port_max_width', model.port_max_width,
        'port_max_height', model.port_max_height,
        'total_pixels', model.total_pixels,
        'notes', model.notes,
        'created_at', model.created_at,
        'updated_at', model.updated_at
      ) order by model.id)
      from public.controller_models as model
    ), '[]'::jsonb)
  )
  into backup;

  if jsonb_array_length(backup -> 'projects') > 10000
    or jsonb_array_length(backup -> 'materials') > 10000
    or jsonb_array_length(backup -> 'controllerModels') > 10000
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
  restored_controller_models integer := 0;
  schema_version integer;
begin
  if not public.is_app_admin() then
    raise exception 'Administrator role required'
      using errcode = '42501';
  end if;

  schema_version := case
    when (p_backup ->> 'schemaVersion') ~ '^[0-9]+$'
      then (p_backup ->> 'schemaVersion')::integer
    else null
  end;
  if jsonb_typeof(p_backup) <> 'object'
    or (p_backup ->> 'format') is distinct from 'ledwallcalculator-backup'
    or schema_version is null
    or schema_version not in (1, 2)
    or jsonb_typeof(p_backup -> 'projects') is distinct from 'array'
    or jsonb_typeof(p_backup -> 'materials') is distinct from 'array'
    or (schema_version = 2 and jsonb_typeof(p_backup -> 'controllerModels') is distinct from 'array')
  then
    raise exception 'Invalid backup format'
      using errcode = '22023';
  end if;

  if jsonb_array_length(p_backup -> 'projects') > 10000
    or jsonb_array_length(p_backup -> 'materials') > 10000
    or (schema_version = 2 and jsonb_array_length(p_backup -> 'controllerModels') > 10000)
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
    technical_settings,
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
    coalesce(technical_settings, '{}'::jsonb),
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
    technical_settings jsonb,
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
      technical_settings = excluded.technical_settings,
      deleted_at = excluded.deleted_at,
      deleted_by = excluded.deleted_by;
  get diagnostics restored_projects = row_count;

  if schema_version = 2 then
    insert into public.controller_models (
      id,
      manufacturer,
      model_name,
      port_count,
      port_max_pixels,
      port_max_width,
      port_max_height,
      total_pixels,
      notes,
      created_at,
      updated_at
    )
    select
      id,
      manufacturer,
      model_name,
      port_count,
      port_max_pixels,
      port_max_width,
      port_max_height,
      total_pixels,
      notes,
      coalesce(created_at, now()),
      coalesce(updated_at, now())
    from jsonb_to_recordset(p_backup -> 'controllerModels') as model(
      id uuid,
      manufacturer text,
      model_name text,
      port_count integer,
      port_max_pixels bigint,
      port_max_width integer,
      port_max_height integer,
      total_pixels bigint,
      notes text,
      created_at timestamptz,
      updated_at timestamptz
    )
    on conflict (id) do update
    set manufacturer = excluded.manufacturer,
        model_name = excluded.model_name,
        port_count = excluded.port_count,
        port_max_pixels = excluded.port_max_pixels,
        port_max_width = excluded.port_max_width,
        port_max_height = excluded.port_max_height,
        total_pixels = excluded.total_pixels,
        notes = excluded.notes;
    get diagnostics restored_controller_models = row_count;
  end if;

  return jsonb_build_object(
    'projects', restored_projects,
    'materials', restored_materials,
    'controllerModels', restored_controller_models
  );
end;
$$;

commit;
