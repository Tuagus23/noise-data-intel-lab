create table if not exists public.simulation_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default 'Simulasi tanpa judul'
    check (char_length(name) between 1 and 120),
  parameters jsonb not null
    check (jsonb_typeof(parameters) = 'object'),
  metrics jsonb not null
    check (jsonb_typeof(metrics) = 'object'),
  created_at timestamptz not null default now()
);

create index if not exists simulation_runs_user_created_at_idx
  on public.simulation_runs (user_id, created_at desc);

alter table public.simulation_runs enable row level security;

revoke all on table public.simulation_runs from public, anon;
grant select, insert, update, delete on table public.simulation_runs to authenticated;

create policy "Users can view their own simulation runs"
  on public.simulation_runs
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert their own simulation runs"
  on public.simulation_runs
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own simulation runs"
  on public.simulation_runs
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own simulation runs"
  on public.simulation_runs
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
