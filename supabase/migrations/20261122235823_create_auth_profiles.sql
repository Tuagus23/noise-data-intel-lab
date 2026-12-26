create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text not null
    check (username = lower(username) and username ~ '^[a-z0-9][a-z0-9._-]{1,31}$'),
  full_name text not null
    check (char_length(btrim(full_name)) > 0),
  role text not null default 'student'
    check (role in ('student', 'super_admin')),
  created_at timestamptz not null default now()
);

create unique index if not exists profiles_username_lower_idx
  on public.profiles (lower(username));

alter table public.profiles enable row level security;

revoke all on table public.profiles from public, anon, authenticated;
grant select on table public.profiles to authenticated;

create policy "Users can read their own profile or super admins can read all"
  on public.profiles
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or (select auth.jwt() -> 'app_metadata' ->> 'role') = 'super_admin'
  );
