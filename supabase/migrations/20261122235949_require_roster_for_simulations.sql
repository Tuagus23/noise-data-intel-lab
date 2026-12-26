drop policy if exists "Users can view their own simulation runs" on public.simulation_runs;
drop policy if exists "Users can insert their own simulation runs" on public.simulation_runs;
drop policy if exists "Users can update their own simulation runs" on public.simulation_runs;
drop policy if exists "Users can delete their own simulation runs" on public.simulation_runs;

create policy "Rostered users can view their own simulation runs"
  on public.simulation_runs
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.user_id = (select auth.uid())
    )
  );

create policy "Rostered users can insert their own simulation runs"
  on public.simulation_runs
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.user_id = (select auth.uid())
    )
  );

create policy "Rostered users can update their own simulation runs"
  on public.simulation_runs
  for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.user_id = (select auth.uid())
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.user_id = (select auth.uid())
    )
  );

create policy "Rostered users can delete their own simulation runs"
  on public.simulation_runs
  for delete
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.user_id = (select auth.uid())
    )
  );
