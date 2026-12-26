drop policy if exists "Users can read their own profile or super admins can read all" on public.profiles;

create policy "Users can read their own profile or super admins can read all"
  on public.profiles
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'super_admin'
  );
