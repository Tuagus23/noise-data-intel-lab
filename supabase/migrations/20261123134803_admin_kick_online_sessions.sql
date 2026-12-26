alter table public.profiles
  add column if not exists last_seen_at timestamptz;

create or replace function private.is_current_session_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.sessions s
    where s.id = nullif((select auth.jwt() ->> 'session_id'), '')::uuid
      and s.user_id = (select auth.uid())
      and (s.not_after is null or s.not_after > now())
  );
$$;

revoke all on function private.is_current_session_active() from public, anon;
grant execute on function private.is_current_session_active() to authenticated;

create or replace function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.user_id = (select auth.uid())
      and p.role = 'super_admin'
      and (select private.is_current_session_active())
  );
$$;

revoke all on function private.is_super_admin() from public, anon;
grant execute on function private.is_super_admin() to authenticated;

drop policy if exists "Users can read their own profile or super admins can read all" on public.profiles;
create policy "Users can read their own profile or super admins can read all"
  on public.profiles
  for select
  to authenticated
  using (
    (select private.is_current_session_active())
    and (
      (select auth.uid()) = user_id
      or (select private.is_super_admin())
    )
  );

drop policy if exists "Super admins can manage other user roles" on public.profiles;
create policy "Super admins can manage other user roles"
  on public.profiles
  for update
  to authenticated
  using (
    (select private.is_super_admin())
    and user_id <> (select auth.uid())
  )
  with check (
    (select private.is_super_admin())
    and user_id <> (select auth.uid())
  );

drop policy if exists "Rostered users can view their own simulation runs" on public.simulation_runs;
create policy "Rostered users can view their own simulation runs"
  on public.simulation_runs
  for select
  to authenticated
  using (
    (select private.is_current_session_active())
    and (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.user_id = (select auth.uid())
    )
  );

drop policy if exists "Rostered users can insert their own simulation runs" on public.simulation_runs;
create policy "Rostered users can insert their own simulation runs"
  on public.simulation_runs
  for insert
  to authenticated
  with check (
    (select private.is_current_session_active())
    and (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.user_id = (select auth.uid())
    )
  );

drop policy if exists "Rostered users can update their own simulation runs" on public.simulation_runs;
create policy "Rostered users can update their own simulation runs"
  on public.simulation_runs
  for update
  to authenticated
  using (
    (select private.is_current_session_active())
    and (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.user_id = (select auth.uid())
    )
  )
  with check (
    (select private.is_current_session_active())
    and (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.user_id = (select auth.uid())
    )
  );

drop policy if exists "Rostered users can delete their own simulation runs" on public.simulation_runs;
create policy "Rostered users can delete their own simulation runs"
  on public.simulation_runs
  for delete
  to authenticated
  using (
    (select private.is_current_session_active())
    and (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.user_id = (select auth.uid())
    )
  );

drop policy if exists "Super admins can manage all simulation runs" on public.simulation_runs;
create policy "Super admins can manage all simulation runs"
  on public.simulation_runs
  for all
  to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

create or replace function public.heartbeat_user()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
begin
  if actor_id is null or not (select private.is_current_session_active()) then
    return false;
  end if;

  update public.profiles
  set last_seen_at = statement_timestamp()
  where user_id = actor_id;

  return found;
end;
$$;

revoke all on function public.heartbeat_user() from public, anon;
grant execute on function public.heartbeat_user() to authenticated;

create or replace function public.admin_kick_user(target_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  revoked_session_count integer;
begin
  if actor_id is null or not (select private.is_super_admin()) then
    raise exception 'Only an active super admin can kick users' using errcode = '42501';
  end if;

  if target_user_id is null or target_user_id = actor_id then
    raise exception 'Cannot kick the current account' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.profiles p
    where p.user_id = target_user_id
      and p.role = 'user'
      and p.last_seen_at > statement_timestamp() - interval '60 seconds'
  ) then
    raise exception 'Target is not an active regular user' using errcode = '22023';
  end if;

  delete from auth.sessions s
  where s.user_id = target_user_id;
  get diagnostics revoked_session_count = row_count;

  update public.profiles
  set last_seen_at = null
  where user_id = target_user_id;

  return revoked_session_count;
end;
$$;

revoke all on function public.admin_kick_user(uuid) from public, anon;
grant execute on function public.admin_kick_user(uuid) to authenticated;
