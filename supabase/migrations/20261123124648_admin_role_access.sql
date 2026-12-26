alter table public.profiles
  drop constraint if exists profiles_role_check;

update public.profiles
set role = 'user'
where role = 'student';

alter table public.profiles
  alter column role set default 'user',
  add constraint profiles_role_check
    check (role in ('user', 'super_admin'));

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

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
    (select auth.uid()) = user_id
    or (select private.is_super_admin())
  );

grant update (role) on table public.profiles to authenticated;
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

create policy "Super admins can manage all simulation runs"
  on public.simulation_runs
  for all
  to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));
