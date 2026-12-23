-- Rooms, pairing and membership. Design: docs/database-design.md.
-- Browsers have no access to any of this. The server calls the cmd_* and get_*
-- functions with the secret key, passing the verified user id as p_user.

create table public.karaoke_sessions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  status text not null default 'active' check (status in ('active', 'ended')),
  revision bigint not null default 1,
  channel_epoch int not null default 1,
  created_by uuid not null,
  joining_locked boolean not null default false,
  reservations_locked boolean not null default false,
  max_active_per_guest smallint not null default 3
    check (max_active_per_guest between 1 and 20),
  allow_duplicate_songs boolean not null default false,
  created_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '6 hours',
  ended_at timestamptz
);
create index karaoke_sessions_expiry on public.karaoke_sessions (expires_at)
  where status = 'active';

create table public.session_pairings (
  session_id uuid primary key references public.karaoke_sessions on delete cascade,
  pin char(6) not null unique check (pin ~ '^[0-9]{6}$'),
  pin_expires_at timestamptz not null default now() + interval '12 hours',
  room_version int not null default 1,
  host_claim_version int not null default 1,
  host_claim_expires_at timestamptz not null default now() + interval '10 minutes'
);

create table public.session_members (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.karaoke_sessions on delete cascade,
  user_id uuid not null,
  role text not null check (role in ('display', 'host', 'guest')),
  display_name text not null check (char_length(display_name) between 1 and 24),
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  left_at timestamptz,
  removed_at timestamptz
);
-- The TV page and the remote may be open in the same browser, so a user can be
-- one display and one person in a room.
create unique index session_members_display on public.session_members (session_id, user_id)
  where role = 'display';
create unique index session_members_person on public.session_members (session_id, user_id)
  where role in ('host', 'guest');

create table public.command_log (
  user_id uuid not null,
  command_id uuid not null,
  session_id uuid not null references public.karaoke_sessions on delete cascade,
  command_type text not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, command_id)
);
create index command_log_session on public.command_log (session_id);
create index command_log_created on public.command_log (created_at);

create table public.rate_limits (
  bucket text primary key,
  window_start timestamptz not null default now(),
  count int not null default 1
);

alter table public.karaoke_sessions enable row level security;
alter table public.session_pairings enable row level security;
alter table public.session_members enable row level security;
alter table public.command_log enable row level security;
alter table public.rate_limits enable row level security;

------------------------------------------------------------------------ helpers

-- Every room limit is read here, so paid plans can change them in one place.
create function private.room_limits(p_session uuid)
returns table (max_people int)
language sql stable set search_path = ''
as $$ select 50 $$;

create function private.fail(p_code text, p_details jsonb default '{}')
returns jsonb language sql immutable set search_path = ''
as $$ select jsonb_build_object('ok', false, 'code', p_code, 'details', p_details) $$;

-- Adds one to a counter whose window starts at its first hit.
create function private.count_hit(p_bucket text, p_window interval)
returns int language sql volatile set search_path = ''
as $$
  insert into public.rate_limits as r (bucket) values (p_bucket)
  on conflict (bucket) do update set
    count = case when r.window_start + p_window <= now() then 1 else r.count + 1 end,
    window_start = case when r.window_start + p_window <= now() then now() else r.window_start end
  returning count
$$;

create function private.seconds_blocked(p_bucket text, p_limit int, p_window interval)
returns int language sql stable set search_path = ''
as $$
  select coalesce((
    select ceil(extract(epoch from r.window_start + p_window - now()))::int
    from public.rate_limits r
    where r.bucket = p_bucket and r.count >= p_limit and r.window_start + p_window > now()
  ), 0)
$$;

create function private.rate_limited(p_seconds int)
returns jsonb language sql immutable set search_path = ''
as $$ select private.fail('RATE_LIMITED', jsonb_build_object('retryAfter', p_seconds)) $$;

-- Attempts with the same key run one after another, so a burst cannot slip past
-- a limit before it is counted. Always take these locks before a room's lock.
create function private.wait_in_line(p_key text)
returns void language sql volatile set search_path = ''
as $$ select pg_advisory_xact_lock(hashtextextended(p_key, 0)) $$;

create function private.random_pin()
returns text language sql volatile set search_path = ''
as $$
  select lpad(((('x' || encode(extensions.gen_random_bytes(6), 'hex'))::bit(48)::bigint)
    % 1000000)::text, 6, '0')
$$;

create function private.is_open(s public.karaoke_sessions)
returns boolean language sql stable set search_path = ''
as $$ select s.id is not null and s.status = 'active' and s.expires_at > now() $$;

-- Null when the user may act, otherwise the error code. p_need is 'member',
-- 'host' (a host, or the TV itself) or 'display'.
create function private.refusal(s public.karaoke_sessions, p_user uuid, p_need text)
returns text language plpgsql stable set search_path = ''
as $$
declare roles text[];
begin
  select array_agg(m.role) into roles
  from public.session_members m
  where m.session_id = s.id and m.user_id = p_user
    and m.removed_at is null and m.left_at is null;
  if roles is null then return 'NOT_A_MEMBER'; end if;
  if not private.is_open(s) then return 'SESSION_ENDED'; end if;
  if p_need = 'host' and not (roles && array['host', 'display']) then return 'HOST_ONLY'; end if;
  if p_need = 'display' and not ('display' = any (roles)) then return 'DISPLAY_ONLY'; end if;
  return null;
end $$;

create function private.replay(p_user uuid, p_command uuid, p_type text)
returns jsonb language sql stable set search_path = ''
as $$
  select c.result from public.command_log c
  where c.user_id = p_user and c.command_id = p_command and c.command_type = p_type
$$;

-- Marks activity, raises the revision and stores the answer for retries.
create function private.finish(
  p_session uuid, p_user uuid, p_command uuid, p_type text, p_data jsonb default '{}'
) returns jsonb language plpgsql volatile set search_path = ''
as $$
declare answer jsonb;
begin
  update public.karaoke_sessions set
    revision = revision + 1,
    last_activity_at = now(),
    expires_at = now() + interval '6 hours'
  where id = p_session
  returning jsonb_build_object('ok', true, 'revision', revision, 'data', p_data) into answer;
  insert into public.command_log (user_id, command_id, session_id, command_type, result)
  values (p_user, p_command, p_session, p_type, answer);
  return answer;
end $$;

create function private.new_pin(p_session uuid)
returns void language plpgsql volatile set search_path = ''
as $$
begin
  for attempt in 1..20 loop
    begin
      update public.session_pairings
      set pin = private.random_pin(), pin_expires_at = now() + interval '12 hours'
      where session_id = p_session;
      return;
    exception when unique_violation then null;
    end;
  end loop;
  raise exception 'no free PIN';
end $$;

create function private.pairing_json(p_session uuid)
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'sessionId', session_id, 'pin', pin, 'roomVersion', room_version,
    'hostVersion', host_claim_version, 'hostExpiresAt', host_claim_expires_at)
  from public.session_pairings where session_id = p_session
$$;

create function private.end_session(p_session uuid)
returns void language sql volatile set search_path = ''
as $$
  update public.karaoke_sessions set status = 'ended', ended_at = now(), revision = revision + 1
  where id = p_session and status = 'active';
  delete from public.session_pairings where session_id = p_session;
$$;

----------------------------------------------------------------------- commands

create function public.cmd_create_session(
  p_user uuid, p_command uuid, p_name text, p_ip text
) returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  answer jsonb;
  new_id uuid := gen_random_uuid();
  blocked int;
begin
  -- There is no room to lock yet, so repeated requests wait on the user.
  perform private.wait_in_line('user:' || p_user);
  perform private.wait_in_line('ip:' || p_ip);
  answer := private.replay(p_user, p_command, 'create');
  if answer is not null then return answer; end if;

  blocked := greatest(
    private.seconds_blocked('create:user:' || p_user, 5, '1 hour'),
    private.seconds_blocked('create:ip:' || p_ip, 20, '1 hour'));
  if blocked > 0 then return private.rate_limited(blocked); end if;
  perform private.count_hit('create:user:' || p_user, '1 hour');
  perform private.count_hit('create:ip:' || p_ip, '1 hour');

  insert into public.karaoke_sessions (id, name, created_by) values (new_id, p_name, p_user);
  insert into public.session_members (session_id, user_id, role, display_name)
  values (new_id, p_user, 'display', 'TV');
  for attempt in 1..20 loop
    begin
      insert into public.session_pairings (session_id, pin) values (new_id, private.random_pin());
      exit;
    exception when unique_violation then
      if attempt = 20 then raise; end if;
    end;
  end loop;
  return private.finish(new_id, p_user, p_command, 'create', private.pairing_json(new_id));
end $$;

-- Joins with either a PIN, or a room id and version taken from a signed token.
create function public.cmd_join_session(
  p_user uuid, p_command uuid, p_display_name text, p_ip text,
  p_pin text default null, p_session uuid default null, p_version int default null
) returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  answer jsonb;
  target uuid;
  s public.karaoke_sessions;
  m public.session_members;
  blocked int;
begin
  perform private.wait_in_line('user:' || p_user);
  perform private.wait_in_line('ip:' || p_ip);
  blocked := greatest(
    private.seconds_blocked('join:user:' || p_user, 5, '10 minutes'),
    private.seconds_blocked('join:ip:' || p_ip, 30, '10 minutes'));
  if blocked > 0 then return private.rate_limited(blocked); end if;

  select p.session_id into target from public.session_pairings p
  where (p_pin is not null and p.pin = p_pin and p.pin_expires_at > now())
     or (p_pin is null and p.session_id = p_session);
  select * into s from public.karaoke_sessions where id = target for update;

  -- Check again under the lock: the code may have just been changed.
  if not private.is_open(s) or not exists (
    select 1 from public.session_pairings p where p.session_id = s.id
      and case when p_pin is not null then p.pin = p_pin else p.room_version = p_version end
  ) then
    perform private.count_hit('join:user:' || p_user, '10 minutes');
    perform private.count_hit('join:ip:' || p_ip, '10 minutes');
    return private.fail('INVALID_CODE');
  end if;

  answer := private.replay(p_user, p_command, 'join');
  if answer is not null then return answer; end if;

  select * into m from public.session_members
  where session_id = s.id and user_id = p_user and role <> 'display';
  if m.removed_at is not null then return private.fail('REMOVED'); end if;

  if m.id is null or m.left_at is not null then
    if s.joining_locked then return private.fail('JOINING_LOCKED'); end if;
    if (select count(*) from public.session_members x
        where x.session_id = s.id and x.role <> 'display'
          and x.removed_at is null and x.left_at is null)
       >= (select max_people from private.room_limits(s.id)) then
      return private.fail('ROOM_FULL');
    end if;
  end if;

  if m.id is null then
    insert into public.session_members (session_id, user_id, role, display_name)
    values (s.id, p_user, 'guest', p_display_name);
  else
    update public.session_members
    set display_name = p_display_name, left_at = null, last_seen_at = now()
    where id = m.id;
  end if;
  return private.finish(s.id, p_user, p_command, 'join', jsonb_build_object('sessionId', s.id));
end $$;

create function public.cmd_claim_host(
  p_user uuid, p_command uuid, p_display_name text, p_session uuid, p_version int
) returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  answer jsonb;
  s public.karaoke_sessions;
  bucket text := 'claim:user:' || p_user;
  blocked int := private.seconds_blocked('claim:user:' || p_user, 5, '10 minutes');
begin
  if blocked > 0 then return private.rate_limited(blocked); end if;
  select * into s from public.karaoke_sessions where id = p_session for update;
  answer := private.replay(p_user, p_command, 'claim');
  if answer is not null then return answer; end if;

  -- Raising the version uses the code up. The lock lets only one claim win.
  if private.is_open(s) then
    update public.session_pairings set host_claim_version = host_claim_version + 1
    where session_id = s.id and host_claim_version = p_version and host_claim_expires_at > now();
  end if;
  if not private.is_open(s) or not found then
    perform private.count_hit(bucket, '10 minutes');
    return private.fail('INVALID_CODE');
  end if;

  insert into public.session_members (session_id, user_id, role, display_name)
  values (s.id, p_user, 'host', p_display_name)
  on conflict (session_id, user_id) where role in ('host', 'guest') do update
  set role = 'host', display_name = excluded.display_name,
      left_at = null, removed_at = null, last_seen_at = now();
  return private.finish(s.id, p_user, p_command, 'claim', jsonb_build_object('sessionId', s.id));
end $$;

-- Every other command changes an existing room. They share the same opening
-- (lock, retry, permission, rate limit) and differ only in the change itself.
create function private.open_command(
  p_session uuid, p_user uuid, p_command uuid, p_type text, p_need text
) returns jsonb language plpgsql volatile set search_path = ''
as $$
declare
  answer jsonb;
  s public.karaoke_sessions;
  refused text;
  blocked int;
begin
  select * into s from public.karaoke_sessions where id = p_session for update;
  answer := private.replay(p_user, p_command, p_type);
  if answer is not null then return answer; end if;
  refused := private.refusal(s, p_user, p_need);
  if refused is not null then return private.fail(refused); end if;
  blocked := private.seconds_blocked('command:user:' || p_user, 60, '1 minute');
  if blocked > 0 then return private.rate_limited(blocked); end if;
  perform private.count_hit('command:user:' || p_user, '1 minute');
  return null;
end $$;

create function public.cmd_new_host_code(p_user uuid, p_command uuid, p_session uuid)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare early jsonb := private.open_command(p_session, p_user, p_command, 'host-code', 'display');
begin
  if early is not null then return early; end if;
  update public.session_pairings
  set host_claim_version = host_claim_version + 1,
      host_claim_expires_at = now() + interval '10 minutes'
  where session_id = p_session;
  return private.finish(p_session, p_user, p_command, 'host-code', private.pairing_json(p_session));
end $$;

create function public.cmd_rotate_code(p_user uuid, p_command uuid, p_session uuid)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare early jsonb := private.open_command(p_session, p_user, p_command, 'rotate', 'host');
begin
  if early is not null then return early; end if;
  perform private.new_pin(p_session);
  update public.session_pairings set room_version = room_version + 1 where session_id = p_session;
  return private.finish(p_session, p_user, p_command, 'rotate', private.pairing_json(p_session));
end $$;

-- Only the settings present in p_changes are changed.
create function public.cmd_update_session(
  p_user uuid, p_command uuid, p_session uuid, p_changes jsonb
) returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare early jsonb := private.open_command(p_session, p_user, p_command, 'update', 'host');
begin
  if early is not null then return early; end if;
  update public.karaoke_sessions set
    name = coalesce(p_changes ->> 'name', name),
    joining_locked = coalesce((p_changes ->> 'joiningLocked')::boolean, joining_locked),
    reservations_locked = coalesce((p_changes ->> 'reservationsLocked')::boolean, reservations_locked),
    max_active_per_guest = coalesce((p_changes ->> 'maxActivePerGuest')::smallint, max_active_per_guest),
    allow_duplicate_songs = coalesce((p_changes ->> 'allowDuplicateSongs')::boolean, allow_duplicate_songs)
  where id = p_session;
  return private.finish(p_session, p_user, p_command, 'update');
end $$;

-- p_member null means the caller's own name.
create function public.cmd_rename_member(
  p_user uuid, p_command uuid, p_session uuid, p_member uuid, p_display_name text
) returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare early jsonb := private.open_command(
  p_session, p_user, p_command, 'rename', case when p_member is null then 'member' else 'host' end);
begin
  if early is not null then return early; end if;
  update public.session_members set display_name = p_display_name
  where session_id = p_session and role <> 'display' and removed_at is null and left_at is null
    and case when p_member is null then user_id = p_user else id = p_member end;
  if not found then return private.fail('NOT_FOUND'); end if;
  return private.finish(p_session, p_user, p_command, 'rename');
end $$;

create function public.cmd_remove_member(
  p_user uuid, p_command uuid, p_session uuid, p_member uuid
) returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare early jsonb := private.open_command(p_session, p_user, p_command, 'remove', 'host');
begin
  if early is not null then return early; end if;
  -- Nobody can remove the TV or themselves. Leaving is a separate command.
  update public.session_members set removed_at = now(), role = 'guest'
  where session_id = p_session and id = p_member and role <> 'display' and user_id <> p_user
    and removed_at is null and left_at is null;
  if not found then return private.fail('NOT_FOUND'); end if;
  -- Moves everyone else to a new live channel in Phase 3.
  update public.karaoke_sessions set channel_epoch = channel_epoch + 1 where id = p_session;
  return private.finish(p_session, p_user, p_command, 'remove');
end $$;

create function public.cmd_leave_session(p_user uuid, p_command uuid, p_session uuid)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare early jsonb := private.open_command(p_session, p_user, p_command, 'leave', 'member');
begin
  if early is not null then return early; end if;
  update public.session_members set left_at = now(), role = 'guest'
  where session_id = p_session and user_id = p_user and role <> 'display' and left_at is null;
  if not found then return private.fail('NOT_FOUND'); end if;
  return private.finish(p_session, p_user, p_command, 'leave');
end $$;

create function public.cmd_end_session(p_user uuid, p_command uuid, p_session uuid)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare early jsonb := private.open_command(p_session, p_user, p_command, 'end', 'host');
begin
  if early is not null then return early; end if;
  perform private.end_session(p_session);
  return private.finish(p_session, p_user, p_command, 'end');
end $$;

-------------------------------------------------------------------------- reads

create function public.get_session_pairing(p_user uuid, p_session uuid)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  s public.karaoke_sessions;
  refused text;
begin
  select * into s from public.karaoke_sessions where id = p_session for update;
  refused := private.refusal(s, p_user, 'host');
  if refused is not null then return private.fail(refused); end if;
  -- An expired PIN is replaced when someone looks at it. The QR stays valid.
  if exists (select 1 from public.session_pairings
             where session_id = p_session and pin_expires_at <= now()) then
    perform private.new_pin(p_session);
  end if;
  return jsonb_build_object('ok', true, 'revision', s.revision, 'data',
    private.pairing_json(p_session) - 'hostVersion' - 'hostExpiresAt');
end $$;

-- p_as_display separates the TV from a remote open in the same browser.
create function public.get_session_snapshot(p_user uuid, p_session uuid, p_as_display boolean)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  s public.karaoke_sessions;
  me public.session_members;
begin
  select * into me from public.session_members
  where session_id = p_session and user_id = p_user and (role = 'display') = p_as_display;
  if me.removed_at is not null then return private.fail('REMOVED'); end if;
  if me.id is null or me.left_at is not null then return private.fail('NOT_A_MEMBER'); end if;
  select * into s from public.karaoke_sessions where id = p_session;
  if not private.is_open(s) then return private.fail('SESSION_ENDED'); end if;

  update public.session_members set last_seen_at = now()
  where id = me.id and last_seen_at < now() - interval '30 seconds';

  return jsonb_build_object('ok', true, 'revision', s.revision, 'data', jsonb_build_object(
    'session', jsonb_build_object(
      'id', s.id, 'name', s.name,
      'rules', jsonb_build_object(
        'joiningLocked', s.joining_locked, 'reservationsLocked', s.reservations_locked,
        'maxActivePerGuest', s.max_active_per_guest,
        'allowDuplicateSongs', s.allow_duplicate_songs)),
    'me', jsonb_build_object(
      'memberId', me.id, 'role', me.role, 'displayName', me.display_name),
    'members', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'memberId', m.id, 'role', m.role, 'displayName', m.display_name,
        'online', m.last_seen_at > now() - interval '150 seconds') order by m.joined_at, m.id), '[]')
      from public.session_members m
      where m.session_id = s.id and m.role <> 'display'
        and m.removed_at is null and m.left_at is null)));
end $$;

------------------------------------------------------------------- housekeeping

create function private.run_housekeeping()
returns void language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform private.end_session(id) from public.karaoke_sessions
  where status = 'active' and expires_at <= now();
  delete from public.command_log where created_at < now() - interval '24 hours';
  delete from public.rate_limits where window_start < now() - interval '24 hours';
end $$;

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('kantayo-housekeeping', '*/10 * * * *', 'select private.run_housekeeping()');

------------------------------------------------------------------------- grants

grant execute on function
  public.cmd_create_session, public.cmd_join_session, public.cmd_claim_host,
  public.cmd_new_host_code, public.cmd_rotate_code, public.cmd_update_session,
  public.cmd_rename_member, public.cmd_remove_member, public.cmd_leave_session,
  public.cmd_end_session, public.get_session_pairing, public.get_session_snapshot
to service_role;
