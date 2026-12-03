create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(trim(name)) between 1 and 80),
  category text not null default '기타' check (char_length(trim(category)) between 1 and 40),
  unit text not null default '개' check (char_length(trim(unit)) between 1 and 20),
  notes text check (notes is null or char_length(notes) <= 120),
  created_at timestamptz not null default now()
);

alter table public.materials enable row level security;

drop policy if exists "Authenticated users can read materials" on public.materials;
create policy "Authenticated users can read materials"
  on public.materials for select
  to authenticated
  using (true);

drop policy if exists "Authenticated users can add materials" on public.materials;
create policy "Authenticated users can add materials"
  on public.materials for insert
  to authenticated
  with check (true);

drop policy if exists "Authenticated users can edit materials" on public.materials;
create policy "Authenticated users can edit materials"
  on public.materials for update
  to authenticated
  using (true)
  with check (true);

grant select, insert, update on public.materials to authenticated;
revoke all on public.materials from anon;

insert into public.materials (name, category, unit, notes)
values
  ('HDMI 케이블', '영상', '개', '길이와 지원 해상도 확인'),
  ('컨트롤러 랜선', '데이터', '개', '컨트롤러 인입용'),
  ('전원 인입 케이블', '전원', '개', '현장 전원 위치 확인'),
  ('전원 분배기', '전원', '개', '필요한 전원 회로 수 확인'),
  ('LED 설치 브라켓', '설치', '개', '설치 구조물 규격 확인')
on conflict (name) do nothing;
