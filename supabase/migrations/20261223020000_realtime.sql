-- Live room updates. Protocol: docs/realtime-protocol.md.

-- Raised whenever the PIN or room code changes, so that screens allowed to show
-- the codes know to fetch them again. The codes themselves are never broadcast.
alter table public.session_pairings add column code_version int not null default 1;

create or replace function private.new_pin(p_session uuid)
returns void language plpgsql volatile set search_path = ''
as $$
begin
  for attempt in 1..20 loop
    begin
      update public.session_pairings
      set pin = private.random_pin(), pin_expires_at = now() + interval '12 hours',
          code_version = code_version + 1
      where session_id = p_session;
      return;
    exception when unique_violation then null;
    end;
  end loop;
  raise exception 'no free PIN';
end $$;

------------------------------------------------------------- shapes of the state

create function private.topic(p_session uuid, p_epoch int)
returns text language sql immutable set search_path = ''
as $$ select 'session:' || p_session || ':' || p_epoch $$;

create function private.session_json(s public.karaoke_sessions)
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'id', s.id, 'name', s.name,
    'codeVersion', (select code_version from public.session_pairings where session_id = s.id),
    'rules', jsonb_build_object(
      'joiningLocked', s.joining_locked, 'reservationsLocked', s.reservations_locked,
      'maxActivePerGuest', s.max_active_per_guest,
      'allowDuplicateSongs', s.allow_duplicate_songs))
$$;

create function private.members_json(p_session uuid)
returns jsonb language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'memberId', m.id, 'role', m.role, 'displayName', m.display_name,
    'online', m.last_seen_at > now() - interval '150 seconds') order by m.joined_at, m.id), '[]')
  from public.session_members m
  where m.session_id = p_session and m.role <> 'display'
    and m.removed_at is null and m.left_at is null
$$;

------------------------------------------------------------------- broadcasting

-- Best effort: realtime.send never fails the command, it only logs a warning.
-- Screens find out about a lost message from the revision.
create function private.announce(p_topic text, p_event text, p_revision bigint, p_data jsonb)
returns void language sql volatile set search_path = ''
as $$
  select realtime.send(
    jsonb_build_object('v', 1, 'revision', p_revision, 'serverTime', now(), 'data', p_data),
    p_event, p_topic, true)
$$;

-- One command raises the revision by one and sends one message.
create or replace function private.finish(
  p_session uuid, p_user uuid, p_command uuid, p_type text, p_data jsonb default '{}'
) returns jsonb language plpgsql volatile set search_path = ''
as $$
declare
  answer jsonb;
  s public.karaoke_sessions;
begin
  update public.karaoke_sessions set
    revision = revision + 1,
    last_activity_at = now(),
    expires_at = now() + interval '6 hours'
  where id = p_session
  returning * into s;
  answer := jsonb_build_object('ok', true, 'revision', s.revision, 'data', p_data);
  insert into public.command_log (user_id, command_id, session_id, command_type, result)
  values (p_user, p_command, p_session, p_type, answer);

  if p_type = 'end' then
    perform private.announce(
      private.topic(s.id, s.channel_epoch), 'session.ended', s.revision, '{}');
  elsif p_type = 'remove' then
    -- The old channel, where the removed person may still be listening. They
    -- learn nothing except that everyone has moved.
    perform private.announce(
      private.topic(s.id, s.channel_epoch - 1), 'channel.moved', s.revision, '{}');
  elsif p_type <> 'create' then
    perform private.announce(
      private.topic(s.id, s.channel_epoch), 'state.changed', s.revision,
      case
        when p_type in ('join', 'claim', 'rename', 'leave')
          then jsonb_build_object('members', private.members_json(s.id))
        when p_type in ('update', 'rotate')
          then jsonb_build_object('session', private.session_json(s))
        else '{}'
      end);
  end if;
  return answer;
end $$;

create or replace function private.end_session(p_session uuid)
returns void language sql volatile set search_path = ''
as $$
  update public.karaoke_sessions set status = 'ended', ended_at = now()
  where id = p_session and status = 'active';
  delete from public.session_pairings where session_id = p_session;
$$;

create or replace function private.run_housekeeping()
returns void language plpgsql volatile security definer set search_path = ''
as $$
declare s public.karaoke_sessions;
begin
  for s in
    update public.karaoke_sessions set revision = revision + 1
    where status = 'active' and expires_at <= now() returning *
  loop
    perform private.end_session(s.id);
    perform private.announce(
      private.topic(s.id, s.channel_epoch), 'session.ended', s.revision, '{}');
  end loop;
  delete from public.command_log where created_at < now() - interval '24 hours';
  delete from public.rate_limits where window_start < now() - interval '24 hours';
end $$;

-------------------------------------------------------------------------- reads

create or replace function public.get_session_snapshot(
  p_user uuid, p_session uuid, p_as_display boolean
) returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  s public.karaoke_sessions;
  me public.session_members;
begin
  select * into me from public.session_members
  where session_id = p_session and user_id = p_user and (role = 'display') = p_as_display;
  if me.removed_at is not null then return private.fail('REMOVED'); end if;
  if me.id is null or me.left_at is not null then return private.fail('NOT_A_MEMBER'); end if;
  -- Read the revision first. If something changes meanwhile, the rest is newer
  -- than the revision says, and the coming message simply repeats it.
  select * into s from public.karaoke_sessions where id = p_session;
  if not private.is_open(s) then return private.fail('SESSION_ENDED'); end if;

  update public.session_members set last_seen_at = now()
  where id = me.id and last_seen_at < now() - interval '30 seconds';

  return jsonb_build_object('ok', true, 'revision', s.revision, 'data', jsonb_build_object(
    'session', private.session_json(s),
    'me', jsonb_build_object(
      'memberId', me.id, 'role', me.role, 'displayName', me.display_name),
    'members', private.members_json(s.id),
    'channelTopic', private.topic(s.id, s.channel_epoch)));
end $$;

-- Marks someone present and says how far the room has moved. A newer revision
-- than their own means that they missed a message.
create function public.touch_session_member(
  p_user uuid, p_session uuid, p_as_display boolean
) returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  s public.karaoke_sessions;
  me public.session_members;
begin
  update public.session_members set last_seen_at = now()
  where session_id = p_session and user_id = p_user and (role = 'display') = p_as_display
  returning * into me;
  if me.removed_at is not null then return private.fail('REMOVED'); end if;
  if me.id is null or me.left_at is not null then return private.fail('NOT_A_MEMBER'); end if;
  select * into s from public.karaoke_sessions where id = p_session;
  if not private.is_open(s) then return private.fail('SESSION_ENDED'); end if;
  return jsonb_build_object('ok', true, 'revision', s.revision, 'data', '{}'::jsonb);
end $$;

grant execute on function public.touch_session_member to service_role;

------------------------------------------------------------------------- access

create function private.can_read_topic(p_topic text)
returns boolean language plpgsql stable security definer set search_path = ''
as $$
declare parts text[] := regexp_match(p_topic, '^session:([0-9a-f-]{36}):([0-9]{1,9})$');
begin
  if parts is null then return false; end if;
  return exists (
    select 1
    from public.karaoke_sessions s
    join public.session_members m on m.session_id = s.id
    where s.id = parts[1]::uuid and s.channel_epoch = parts[2]::int
      and private.is_open(s)
      and m.user_id = (select auth.uid()) and m.removed_at is null and m.left_at is null);
exception when invalid_text_representation then
  return false;
end $$;

-- A policy runs as the listener, so they need this one function. It answers only
-- about themselves. They still cannot use the private schema by name.
grant execute on function private.can_read_topic(text) to authenticated;

-- Members may listen. There is no insert policy, so no browser can send.
create policy "members receive room events"
on realtime.messages for select to authenticated
using (extension = 'broadcast' and private.can_read_topic((select realtime.topic())));
