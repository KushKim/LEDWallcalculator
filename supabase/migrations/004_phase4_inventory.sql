begin;

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  model text check (model is null or length(model) <= 80),
  specification text check (specification is null or length(specification) <= 160),
  quantity numeric(14, 3) not null default 0 check (quantity >= 0),
  unit text not null check (length(trim(unit)) between 1 and 20),
  location text check (location is null or length(location) <= 100),
  notes text check (notes is null or length(notes) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists inventory_items_name_idx
  on public.inventory_items (lower(name), lower(unit));

create table if not exists public.project_equipment (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  inventory_item_id uuid not null references public.inventory_items(id) on delete restrict,
  reserved_quantity numeric(14, 3) not null default 0 check (reserved_quantity >= 0),
  checked_out_quantity numeric(14, 3) not null default 0 check (checked_out_quantity >= 0),
  returned_quantity numeric(14, 3) not null default 0 check (returned_quantity >= 0),
  damaged_quantity numeric(14, 3) not null default 0 check (damaged_quantity >= 0),
  lost_quantity numeric(14, 3) not null default 0 check (lost_quantity >= 0),
  checkout_by text check (checkout_by is null or length(checkout_by) <= 80),
  checkout_at timestamptz,
  due_at date,
  notes text check (notes is null or length(notes) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, inventory_item_id),
  check (returned_quantity + damaged_quantity + lost_quantity <= checked_out_quantity),
  check (checked_out_quantity <= reserved_quantity)
);

create index if not exists project_equipment_item_idx
  on public.project_equipment (inventory_item_id);

create or replace view public.inventory_availability as
select
  item.id,
  item.name,
  item.model,
  item.specification,
  item.quantity,
  item.unit,
  item.location,
  item.notes,
  item.updated_at,
  item.quantity - coalesce(sum(greatest(equipment.reserved_quantity - equipment.checked_out_quantity, 0)), 0)
    as available_quantity
from public.inventory_items as item
left join public.project_equipment as equipment
  on equipment.inventory_item_id = item.id
group by item.id;

create table if not exists public.equipment_movements (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  inventory_item_id uuid not null references public.inventory_items(id) on delete restrict,
  changed_by uuid references auth.users(id) on delete set null,
  action text not null   check (action in ('reserve', 'release', 'checkout', 'return', 'damage', 'loss')),
  quantity numeric(14, 3) not null check (quantity > 0),
  created_at timestamptz not null default now()
);

create index if not exists equipment_movements_project_idx
  on public.equipment_movements (project_id, created_at desc);

alter table public.inventory_items enable row level security;
alter table public.project_equipment enable row level security;
alter table public.equipment_movements enable row level security;

revoke all on public.inventory_items, public.project_equipment, public.equipment_movements
  from public, anon, authenticated;
grant select, insert, update, delete on public.inventory_items to authenticated;
grant select on public.project_equipment, public.equipment_movements to authenticated;
revoke all on public.inventory_availability from public, anon, authenticated;
grant select on public.inventory_availability to authenticated;

drop policy if exists "Authenticated users can read inventory items" on public.inventory_items;
create policy "Authenticated users can read inventory items"
  on public.inventory_items for select
  to authenticated
  using (true);

drop policy if exists "Admins manage inventory items" on public.inventory_items;
create policy "Admins manage inventory items"
  on public.inventory_items for all
  to authenticated
  using (public.is_app_admin())
  with check (public.is_app_admin());

drop policy if exists "Users can read equipment for visible projects" on public.project_equipment;
create policy "Users can read equipment for visible projects"
  on public.project_equipment for select
  to authenticated
  using (
    exists (
      select 1
      from public.projects as project
      where project.id = project_equipment.project_id
        and (project.deleted_at is null or public.is_app_admin())
    )
  );

drop policy if exists "Users can read movements for visible projects" on public.equipment_movements;
create policy "Users can read movements for visible projects"
  on public.equipment_movements for select
  to authenticated
  using (
    exists (
      select 1
      from public.projects as project
      where project.id = equipment_movements.project_id
        and (project.deleted_at is null or public.is_app_admin())
    )
  );

create or replace function public.set_inventory_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists inventory_items_set_updated_at on public.inventory_items;
create trigger inventory_items_set_updated_at
  before update on public.inventory_items
  for each row execute function public.set_inventory_updated_at();

drop trigger if exists project_equipment_set_updated_at on public.project_equipment;
create trigger project_equipment_set_updated_at
  before update on public.project_equipment
  for each row execute function public.set_inventory_updated_at();

revoke all on function public.set_inventory_updated_at() from public, anon, authenticated;

create or replace function public.record_equipment_movement(
  p_project_id uuid,
  p_inventory_item_id uuid,
  p_action text,
  p_quantity numeric,
  p_checkout_by text default null,
  p_due_at date default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  item_record public.inventory_items%rowtype;
  equipment_record public.project_equipment%rowtype;
  outstanding numeric(14, 3);
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity <= 0 or p_quantity > 1000000
    or p_quantity <> round(p_quantity, 3)
  then
    raise exception 'Quantity must be greater than zero and at most 1,000,000'
      using errcode = '22023';
  end if;
  if p_action is null or p_action not in ('reserve', 'release', 'checkout', 'return', 'damage', 'loss') then
    raise exception 'Unsupported equipment action' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.projects
    where id = p_project_id and deleted_at is null
  ) then
    raise exception 'Active project not found' using errcode = 'P0002';
  end if;

  select * into item_record
  from public.inventory_items
  where id = p_inventory_item_id
  for update;
  if not found then
    raise exception 'Inventory item not found' using errcode = 'P0002';
  end if;

  insert into public.project_equipment (project_id, inventory_item_id)
  values (p_project_id, p_inventory_item_id)
  on conflict (project_id, inventory_item_id) do nothing;
  select * into equipment_record
  from public.project_equipment
  where project_id = p_project_id and inventory_item_id = p_inventory_item_id
  for update;

  if p_action = 'reserve' then
    if item_record.quantity - (
      select coalesce(sum(greatest(reserved_quantity - checked_out_quantity, 0)), 0)
      from public.project_equipment
      where inventory_item_id = p_inventory_item_id
    ) < p_quantity then
      raise exception 'Insufficient unreserved inventory' using errcode = '23514';
    end if;
    update public.project_equipment
    set reserved_quantity = reserved_quantity + p_quantity
    where id = equipment_record.id;
  elsif p_action = 'release' then
    if equipment_record.reserved_quantity - equipment_record.checked_out_quantity < p_quantity then
      raise exception 'Release quantity exceeds the uncollected reservation' using errcode = '23514';
    end if;
    update public.project_equipment
    set reserved_quantity = reserved_quantity - p_quantity
    where id = equipment_record.id;
  elsif p_action = 'checkout' then
    if equipment_record.reserved_quantity - equipment_record.checked_out_quantity < p_quantity then
      raise exception 'Checkout quantity exceeds the project reservation' using errcode = '23514';
    end if;
    if item_record.quantity < p_quantity then
      raise exception 'Insufficient inventory for checkout' using errcode = '23514';
    end if;
    update public.inventory_items
    set quantity = quantity - p_quantity
    where id = p_inventory_item_id;
    update public.project_equipment
    set checked_out_quantity = checked_out_quantity + p_quantity,
        checkout_by = coalesce(nullif(trim(p_checkout_by), ''), checkout_by),
        checkout_at = coalesce(checkout_at, now()),
        due_at = coalesce(p_due_at, due_at)
    where id = equipment_record.id;
  else
    outstanding := equipment_record.checked_out_quantity
      - equipment_record.returned_quantity
      - equipment_record.damaged_quantity
      - equipment_record.lost_quantity;
    if outstanding < p_quantity then
      raise exception 'Quantity exceeds the outstanding equipment balance' using errcode = '23514';
    end if;
    if p_action = 'return' then
      update public.inventory_items
      set quantity = quantity + p_quantity
      where id = p_inventory_item_id;
      update public.project_equipment
      set returned_quantity = returned_quantity + p_quantity
      where id = equipment_record.id;
    elsif p_action = 'damage' then
      update public.project_equipment
      set damaged_quantity = damaged_quantity + p_quantity
      where id = equipment_record.id;
    else
      update public.project_equipment
      set lost_quantity = lost_quantity + p_quantity
      where id = equipment_record.id;
    end if;
  end if;

  insert into public.equipment_movements (
    project_id, inventory_item_id, changed_by, action, quantity
  )
  values (p_project_id, p_inventory_item_id, auth.uid(), p_action, p_quantity);

  return jsonb_build_object(
    'project_id', p_project_id,
    'inventory_item_id', p_inventory_item_id,
    'action', p_action,
    'quantity', p_quantity
  );
end;
$$;

revoke all on function public.record_equipment_movement(uuid, uuid, text, numeric, text, date)
  from public, anon;
grant execute on function public.record_equipment_movement(uuid, uuid, text, numeric, text, date)
  to authenticated;

create or replace function public.guard_project_equipment_soft_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.deleted_at is null and new.deleted_at is not null
    and exists (
      select 1
      from public.project_equipment as equipment
      where equipment.project_id = old.id
        and equipment.checked_out_quantity
          > equipment.returned_quantity + equipment.damaged_quantity + equipment.lost_quantity
    )
  then
    raise exception 'Return or reconcile checked-out equipment before deleting this project'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.release_project_equipment_reservations()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.deleted_at is null and new.deleted_at is not null then
    update public.project_equipment
    set reserved_quantity = checked_out_quantity
    where project_id = new.id
      and reserved_quantity > checked_out_quantity;
  end if;
  return new;
end;
$$;

drop trigger if exists projects_guard_equipment_soft_delete on public.projects;
create trigger projects_guard_equipment_soft_delete
  before update of deleted_at on public.projects
  for each row execute function public.guard_project_equipment_soft_delete();

drop trigger if exists projects_release_equipment_reservations on public.projects;
create trigger projects_release_equipment_reservations
  after update of deleted_at on public.projects
  for each row execute function public.release_project_equipment_reservations();

revoke all on function public.guard_project_equipment_soft_delete() from public, anon, authenticated;
revoke all on function public.release_project_equipment_reservations() from public, anon, authenticated;

create or replace function public.export_full_backup()
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  backup jsonb;
begin
  if not public.is_app_admin() then
    raise exception 'Administrator role required' using errcode = '42501';
  end if;
  if (select count(*) from public.inventory_items) > 10000
    or (select count(*) from public.project_equipment) > 10000
  then
    raise exception 'Backup exceeds the supported record limit' using errcode = '22023';
  end if;

  backup := public.export_backup();
  backup := jsonb_set(backup, '{schemaVersion}', '3'::jsonb);
  backup := jsonb_set(backup, '{inventoryItems}', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', item.id,
      'name', item.name,
      'model', item.model,
      'specification', item.specification,
      'quantity', item.quantity,
      'unit', item.unit,
      'location', item.location,
      'notes', item.notes,
      'created_at', item.created_at,
      'updated_at', item.updated_at
    ) order by item.id)
    from public.inventory_items as item
  ), '[]'::jsonb));
  backup := jsonb_set(backup, '{projectEquipment}', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', equipment.id,
      'project_id', equipment.project_id,
      'inventory_item_id', equipment.inventory_item_id,
      'reserved_quantity', equipment.reserved_quantity,
      'checked_out_quantity', equipment.checked_out_quantity,
      'returned_quantity', equipment.returned_quantity,
      'damaged_quantity', equipment.damaged_quantity,
      'lost_quantity', equipment.lost_quantity,
      'checkout_by', equipment.checkout_by,
      'checkout_at', equipment.checkout_at,
      'due_at', equipment.due_at,
      'notes', equipment.notes,
      'created_at', equipment.created_at,
      'updated_at', equipment.updated_at
    ) order by equipment.id)
    from public.project_equipment as equipment
  ), '[]'::jsonb));

  if octet_length(backup::text) > 10485760 then
    raise exception 'Backup exceeds the supported size limit' using errcode = '22023';
  end if;
  return backup;
end;
$$;

create or replace function public.restore_full_backup(p_backup jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_backup jsonb;
  base_result jsonb;
  restored_inventory integer;
  restored_equipment integer;
begin
  if not public.is_app_admin() then
    raise exception 'Administrator role required' using errcode = '42501';
  end if;
  if jsonb_typeof(p_backup) <> 'object'
    or (p_backup ->> 'format') is distinct from 'ledwallcalculator-backup'
    or (p_backup ->> 'schemaVersion') is distinct from '3'
    or jsonb_typeof(p_backup -> 'inventoryItems') is distinct from 'array'
    or jsonb_typeof(p_backup -> 'projectEquipment') is distinct from 'array'
    or jsonb_array_length(p_backup -> 'inventoryItems') > 10000
    or jsonb_array_length(p_backup -> 'projectEquipment') > 10000
    or octet_length(p_backup::text) > 10485760
  then
    raise exception 'Invalid or oversized inventory backup format' using errcode = '22023';
  end if;

  base_backup := jsonb_set(p_backup, '{schemaVersion}', '2'::jsonb);
  base_backup := base_backup - 'inventoryItems' - 'projectEquipment';
  base_result := public.restore_backup(base_backup);

  insert into public.inventory_items (
    id, name, model, specification, quantity, unit, location, notes, created_at, updated_at
  )
  select
    id, name, model, specification, quantity, unit, location, notes,
    coalesce(created_at, now()), coalesce(updated_at, now())
  from jsonb_to_recordset(p_backup -> 'inventoryItems') as item(
    id uuid,
    name text,
    model text,
    specification text,
    quantity numeric,
    unit text,
    location text,
    notes text,
    created_at timestamptz,
    updated_at timestamptz
  )
  on conflict (id) do update
  set name = excluded.name,
      model = excluded.model,
      specification = excluded.specification,
      quantity = excluded.quantity,
      unit = excluded.unit,
      location = excluded.location,
      notes = excluded.notes;
  get diagnostics restored_inventory = row_count;

  insert into public.project_equipment (
    id, project_id, inventory_item_id, reserved_quantity, checked_out_quantity,
    returned_quantity, damaged_quantity, lost_quantity, checkout_by, checkout_at,
    due_at, notes, created_at, updated_at
  )
  select
    id, project_id, inventory_item_id, reserved_quantity, checked_out_quantity,
    returned_quantity, damaged_quantity, lost_quantity, checkout_by, checkout_at,
    due_at, notes, coalesce(created_at, now()), coalesce(updated_at, now())
  from jsonb_to_recordset(p_backup -> 'projectEquipment') as equipment(
    id uuid,
    project_id uuid,
    inventory_item_id uuid,
    reserved_quantity numeric,
    checked_out_quantity numeric,
    returned_quantity numeric,
    damaged_quantity numeric,
    lost_quantity numeric,
    checkout_by text,
    checkout_at timestamptz,
    due_at date,
    notes text,
    created_at timestamptz,
    updated_at timestamptz
  )
  on conflict (project_id, inventory_item_id) do update
  set reserved_quantity = excluded.reserved_quantity,
      checked_out_quantity = excluded.checked_out_quantity,
      returned_quantity = excluded.returned_quantity,
      damaged_quantity = excluded.damaged_quantity,
      lost_quantity = excluded.lost_quantity,
      checkout_by = excluded.checkout_by,
      checkout_at = excluded.checkout_at,
      due_at = excluded.due_at,
      notes = excluded.notes;
  get diagnostics restored_equipment = row_count;

  return base_result || jsonb_build_object(
    'inventoryItems', restored_inventory,
    'projectEquipment', restored_equipment
  );
end;
$$;

revoke all on function public.export_full_backup() from public, anon;
revoke all on function public.restore_full_backup(jsonb) from public, anon;
grant execute on function public.export_full_backup() to authenticated;
grant execute on function public.restore_full_backup(jsonb) to authenticated;

commit;
