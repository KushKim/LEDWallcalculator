begin;

alter table public.projects
  drop constraint if exists projects_panel_type_check;

alter table public.projects
  add constraint projects_panel_type_check
  check (panel_type in ('standard', 'square', 'mixed'));

comment on column public.projects.panel_type is
  'Panel type: standard 500x1000mm, square 500x500mm, or mixed 1000mm plus 500mm square panels';

commit;
