create or replace function private.heartbeat_user()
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

revoke all on function private.heartbeat_user() from public, anon;
grant execute on function private.heartbeat_user() to authenticated;

create or replace function public.heartbeat_user()
returns boolean
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.heartbeat_user();
$$;

revoke all on function public.heartbeat_user() from public, anon;
grant execute on function public.heartbeat_user() to authenticated;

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

create or replace function public.admin_kick_user(target_user_id uuid)
returns integer
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.admin_kick_user(target_user_id);
$$;

revoke all on function public.admin_kick_user(uuid) from public, anon;
grant execute on function public.admin_kick_user(uuid) to authenticated;
