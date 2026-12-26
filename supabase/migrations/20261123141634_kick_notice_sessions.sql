create table private.kicked_sessions (
  session_id uuid primary key,
  user_id uuid not null,
  kicked_at timestamptz not null default statement_timestamp()
);

alter table private.kicked_sessions enable row level security;

revoke all on table private.kicked_sessions from public, anon, authenticated;

create or replace function private.was_current_session_kicked()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from private.kicked_sessions k
    where k.session_id = nullif((select auth.jwt() ->> 'session_id'), '')::uuid
      and k.user_id = (select auth.uid())
  );
$$;

revoke all on function private.was_current_session_kicked() from public, anon;
grant execute on function private.was_current_session_kicked() to authenticated;

create or replace function public.was_current_session_kicked()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select private.was_current_session_kicked();
$$;

revoke all on function public.was_current_session_kicked() from public, anon;
grant execute on function public.was_current_session_kicked() to authenticated;

create or replace function private.admin_kick_user(target_user_id uuid)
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

  delete from private.kicked_sessions
  where kicked_at < statement_timestamp() - interval '30 days';

  insert into private.kicked_sessions (session_id, user_id, kicked_at)
  select s.id, s.user_id, statement_timestamp()
  from auth.sessions s
  where s.user_id = target_user_id
  on conflict (session_id) do update
    set user_id = excluded.user_id,
        kicked_at = excluded.kicked_at;

  delete from auth.sessions s
  where s.user_id = target_user_id;
  get diagnostics revoked_session_count = row_count;

  update public.profiles
  set last_seen_at = null
  where user_id = target_user_id;

  return revoked_session_count;
end;
$$;

revoke all on function private.admin_kick_user(uuid) from public, anon;
grant execute on function private.admin_kick_user(uuid) to authenticated;
