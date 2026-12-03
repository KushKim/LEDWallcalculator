begin;

create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'staff' check (role in ('admin', 'staff')),
  created_at timestamptz not null default now()
);

alter table public.user_roles enable row level security;

create or replace function public.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role = 'admin'
  );
$$;

create or replace function public.has_app_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role in ('admin', 'staff')
  );
$$;

revoke all on function public.is_app_admin() from public, anon;
revoke all on function public.has_app_access() from public, anon;
grant execute on function public.is_app_admin() to authenticated;
grant execute on function public.has_app_access() to authenticated;

create or replace function public.prevent_last_admin_removal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'admin' then
    if tg_op = 'DELETE' then
      perform pg_advisory_xact_lock(741852963);
      if (select count(*) from public.user_roles where role = 'admin') <= 1 then
        raise exception 'At least one administrator must remain'
          using errcode = '23514';
      end if;
    elsif new.role <> 'admin' then
      perform pg_advisory_xact_lock(741852963);
      if (select count(*) from public.user_roles where role = 'admin') <= 1 then
        raise exception 'At least one administrator must remain'
          using errcode = '23514';
      end if;
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists user_roles_prevent_last_admin_update on public.user_roles;
create trigger user_roles_prevent_last_admin_update
  before update of role on public.user_roles
  for each row execute function public.prevent_last_admin_removal();

drop trigger if exists user_roles_prevent_last_admin_delete on public.user_roles;
create trigger user_roles_prevent_last_admin_delete
  before delete on public.user_roles
  for each row execute function public.prevent_last_admin_removal();

create or replace function public.sync_auth_user_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.user_roles (user_id, email, role)
    values (new.id, coalesce(new.email, ''), 'staff')
    on conflict (user_id) do nothing;
    return new;
  end if;

  update public.user_roles
  set email = coalesce(new.email, '')
  where user_id = new.id;
  return new;
end;
$$;

drop trigger if exists auth_user_role_created on auth.users;
create trigger auth_user_role_created
  after insert on auth.users
  for each row execute function public.sync_auth_user_role();

drop trigger if exists auth_user_role_email_updated on auth.users;
create trigger auth_user_role_email_updated
  after update of email on auth.users
  for each row execute function public.sync_auth_user_role();

insert into public.user_roles (user_id, email, role)
select id, coalesce(email, ''), 'staff'
from auth.users
on conflict (user_id) do nothing;

revoke all on public.user_roles from public, anon, authenticated;
grant select, update (role) on public.user_roles to authenticated;

drop policy if exists "Users can read their own role or admins can read all roles" on public.user_roles;
create policy "Users can read their own role or admins can read all roles"
  on public.user_roles for select
  to authenticated
  using (user_id = auth.uid() or public.is_app_admin());

drop policy if exists "Admins can update other user roles" on public.user_roles;
create policy "Admins can update other user roles"
  on public.user_roles for update
  to authenticated
  using (public.is_app_admin() and user_id <> auth.uid())
  with check (public.is_app_admin() and user_id <> auth.uid());

alter table public.projects
  add column if not exists version integer not null default 1 check (version > 0),
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references auth.users(id) on delete set null;

create or replace function public.set_project_version_and_timestamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.version := 1;
    new.updated_at := now();
  else
    new.version := old.version + 1;
    new.updated_at := now();
    if old.deleted_at is null and new.deleted_at is not null then
      new.deleted_at := now();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists projects_set_version_and_timestamp on public.projects;
create trigger projects_set_version_and_timestamp
  before insert or update on public.projects
  for each row execute function public.set_project_version_and_timestamp();

create index if not exists projects_active_updated_at_idx
  on public.projects (updated_at desc)
  where deleted_at is null;

create index if not exists projects_deleted_at_idx
  on public.projects (deleted_at desc)
  where deleted_at is not null;

do $$
declare
  existing_policy record;
begin
  for existing_policy in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('projects', 'materials')
  loop
    execute format(
      'drop policy %I on %I.%I',
      existing_policy.policyname,
      existing_policy.schemaname,
      existing_policy.tablename
    );
  end loop;
end;
$$;

create policy "Authorized users can read active projects"
  on public.projects for select
  to authenticated
  using (deleted_at is null and public.has_app_access());

create policy "Admins can read deleted projects"
  on public.projects for select
  to authenticated
  using (deleted_at is not null and public.is_app_admin());

create policy "Authorized users can create projects"
  on public.projects for insert
  to authenticated
  with check (deleted_at is null and public.has_app_access());

create policy "Admins can import projects"
  on public.projects for insert
  to authenticated
  with check (public.is_app_admin());

create policy "Staff can update active projects"
  on public.projects for update
  to authenticated
  using (deleted_at is null and public.has_app_access())
  with check (deleted_at is null and public.has_app_access());

create policy "Admins can update all projects"
  on public.projects for update
  to authenticated
  using (public.is_app_admin())
  with check (public.is_app_admin());

create policy "Authorized users can read materials"
  on public.materials for select
  to authenticated
  using (public.has_app_access());

create policy "Admins can add materials"
  on public.materials for insert
  to authenticated
  with check (public.is_app_admin());

create policy "Admins can edit materials"
  on public.materials for update
  to authenticated
  using (public.is_app_admin())
  with check (public.is_app_admin());

create policy "Admins can delete materials"
  on public.materials for delete
  to authenticated
  using (public.is_app_admin());

revoke all on public.projects, public.materials from public, anon, authenticated;
grant select, insert, update on public.projects to authenticated;
grant select, insert, update, delete on public.materials to authenticated;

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
  then
    raise exception 'Backup exceeds the supported record limit'
      using errcode = '22023';
  end if;

  insert into public.materials (id, name, category, unit, notes, created_at)
  select id, name, category, unit, notes, coalesce(created_at, now())
  from jsonb_to_recordset(p_backup -> 'materials') as material(
    id uuid,
    name text,
    category text,
    unit text,
    notes text,
    created_at timestamptz
  )
  on conflict (id) do update
  set name = excluded.name,
      category = excluded.category,
      unit = excluded.unit,
      notes = excluded.notes;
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

revoke all on function public.export_backup() from public, anon;
grant execute on function public.export_backup() to authenticated;
revoke all on function public.restore_backup(jsonb) from public, anon;
grant execute on function public.restore_backup(jsonb) to authenticated;

commit;
