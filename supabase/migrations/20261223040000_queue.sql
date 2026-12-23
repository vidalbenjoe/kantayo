-- The song queue and what is playing. Design: docs/queue-engine.md.
-- As before, every change happens in a cmd_* function that holds the room's lock.

create table public.queue_items (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.karaoke_sessions on delete cascade,
  song_id uuid not null references public.songs,
  member_id uuid not null references public.session_members on delete cascade,
  status text not null default 'queued'
    check (status in ('queued', 'playing', 'done', 'skipped', 'failed', 'removed')),
  -- 1, 2, 3 and so on while queued; empty otherwise.
  position int check (position > 0),
  fail_reason text check (fail_reason in ('unavailable', 'playback')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'queued') = (position is not null)),
  check ((status = 'failed') = (fail_reason is not null))
);
create index queue_items_waiting on public.queue_items (session_id, position) where status = 'queued';
create unique index queue_items_one_playing on public.queue_items (session_id) where status = 'playing';
create index queue_items_member on public.queue_items (member_id) where status = 'queued';
create index queue_items_song on public.queue_items (song_id);

-- One row for each time a song starts. This is the playback history, so it
-- outlives the room and copies the singer's name as it was.
create table public.playbacks (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references public.karaoke_sessions on delete set null,
  queue_item_id uuid references public.queue_items on delete set null,
  song_id uuid not null references public.songs,
  media_source_id uuid references public.media_sources on delete set null,
  singer_name text not null,
  status text not null default 'active'
    check (status in ('active', 'completed', 'skipped', 'failed', 'ended')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  played_ms int check (played_ms >= 0),
  check ((status = 'active') = (ended_at is null))
);
create unique index playbacks_one_active on public.playbacks (session_id) where status = 'active';
create index playbacks_song on public.playbacks (song_id, started_at);

-- What the room is doing now.
create table public.session_playback (
  session_id uuid primary key references public.karaoke_sessions on delete cascade,
  playback_id uuid references public.playbacks,
  consecutive_failures smallint not null default 0,
  -- The last song that could not be played, until the next one goes well.
  problem_item_id uuid references public.queue_items on delete set null
);
insert into public.session_playback (session_id) select id from public.karaoke_sessions;

alter table public.queue_items enable row level security;
alter table public.playbacks enable row level security;
alter table public.session_playback enable row level security;

------------------------------------------------------------------- state changes

-- The commands never attempt anything else. These triggers make sure that no
-- later code can either: a finished song can never return to the queue.
create function private.check_item_change()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.status <> old.status and (old.status || '>' || new.status) <> all (array[
    'queued>playing', 'queued>removed', 'queued>failed',
    'playing>done', 'playing>skipped', 'playing>failed'
  ]) then
    raise exception 'A reservation cannot go from % to %', old.status, new.status;
  end if;
  if (new.session_id, new.song_id, new.member_id) is distinct from
     (old.session_id, old.song_id, old.member_id) then
    raise exception 'A reservation keeps its room, song and singer';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger check_item_change before update on public.queue_items
  for each row execute function private.check_item_change();

create function private.check_playback_change()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if old.status <> 'active' and new.status <> old.status then
    raise exception 'A playback cannot go from % to %', old.status, new.status;
  end if;
  return new;
end $$;
create trigger check_playback_change before update on public.playbacks
  for each row execute function private.check_playback_change();

---------------------------------------------------------------- shapes and limits

drop function private.room_limits(uuid);
create function private.room_limits(p_session uuid)
returns table (max_people int, max_queue int)
language sql stable set search_path = ''
as $$ select 50, 200 $$;

create function private.item_json(i public.queue_items)
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'id', i.id, 'memberId', i.member_id, 'singerName', m.display_name,
    'song', jsonb_build_object(
      'id', s.id, 'number', s.song_number, 'title', s.title, 'artist', s.artist))
  from public.session_members m, public.songs s
  where m.id = i.member_id and s.id = i.song_id
$$;

create function private.queue_json(p_session uuid)
returns jsonb language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(private.item_json(i) order by i.position), '[]')
  from public.queue_items i where i.session_id = p_session and i.status = 'queued'
$$;

create function private.playback_json(p_session uuid)
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'playbackId', p.playback_id,
    'item', (select private.item_json(i) from public.queue_items i
             join public.playbacks b on b.queue_item_id = i.id where b.id = p.playback_id),
    -- Too many songs failed in a row, so a person must decide to go on.
    'stalled', p.playback_id is null and p.consecutive_failures >= 3,
    'problem', (select jsonb_build_object('title', s.title, 'reason', i.fail_reason)
                from public.queue_items i join public.songs s on s.id = i.song_id
                where i.id = p.problem_item_id))
  from public.session_playback p where p.session_id = p_session
$$;

-- Closes the gaps after a song leaves the queue or moves.
create function private.renumber_queue(p_session uuid)
returns void language sql volatile set search_path = ''
as $$
  update public.queue_items i set position = o.place
  from (select id, row_number() over (order by position, created_at, id) as place
        from public.queue_items where session_id = p_session and status = 'queued') o
  where i.id = o.id and i.position <> o.place
$$;

create function private.drop_reservations(p_session uuid, p_member uuid)
returns void language plpgsql volatile set search_path = ''
as $$
begin
  update public.queue_items set status = 'removed', position = null
  where session_id = p_session and status = 'queued'
    and (p_member is null or member_id = p_member);
  perform private.renumber_queue(p_session);
end $$;

-------------------------------------------------------------- existing functions

create or replace function private.end_session(p_session uuid)
returns void language plpgsql volatile set search_path = ''
as $$
begin
  update public.playbacks set status = 'ended', ended_at = now()
  where session_id = p_session and status = 'active';
  update public.queue_items set status = 'skipped' where session_id = p_session and status = 'playing';
  perform private.drop_reservations(p_session, null);
  update public.session_playback set playback_id = null where session_id = p_session;
  update public.karaoke_sessions set status = 'ended', ended_at = now()
  where id = p_session and status = 'active';
  delete from public.session_pairings where session_id = p_session;
end $$;

create or replace function private.finish(
  p_session uuid, p_user uuid, p_command uuid, p_type text, p_data jsonb default '{}'
) returns jsonb language plpgsql volatile set search_path = ''
as $$
declare
  answer jsonb;
  s public.karaoke_sessions;
  slices text[] := case
    when p_type in ('join', 'claim') then '{members}'
    -- Names appear in the queue, and people who leave take their songs along.
    when p_type in ('rename', 'leave') then '{members,queue}'
    when p_type in ('update', 'rotate') then '{session}'
    when p_type in ('reserve', 'cancel', 'move') then '{queue}'
    when p_type = 'advance' then '{queue,playback}'
    else '{}' end;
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

  if p_type = 'create' then
    insert into public.session_playback (session_id) values (s.id);
  elsif p_type = 'end' then
    perform private.announce(
      private.topic(s.id, s.channel_epoch), 'session.ended', s.revision, '{}');
  elsif p_type = 'remove' then
    -- The old channel, where the removed person may still be listening. They
    -- learn nothing except that everyone has moved.
    perform private.announce(
      private.topic(s.id, s.channel_epoch - 1), 'channel.moved', s.revision, '{}');
  else
    perform private.announce(
      private.topic(s.id, s.channel_epoch), 'state.changed', s.revision,
      case when 'session' = any (slices) then jsonb_build_object('session', private.session_json(s)) else '{}' end
      || case when 'members' = any (slices) then jsonb_build_object('members', private.members_json(s.id)) else '{}' end
      || case when 'queue' = any (slices) then jsonb_build_object('queue', private.queue_json(s.id)) else '{}' end
      || case when 'playback' = any (slices) then jsonb_build_object('playback', private.playback_json(s.id)) else '{}' end);
  end if;
  return answer;
end $$;

create or replace function public.cmd_remove_member(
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
  perform private.drop_reservations(p_session, p_member);
  update public.karaoke_sessions set channel_epoch = channel_epoch + 1 where id = p_session;
  return private.finish(p_session, p_user, p_command, 'remove');
end $$;

create or replace function public.cmd_leave_session(p_user uuid, p_command uuid, p_session uuid)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  early jsonb := private.open_command(p_session, p_user, p_command, 'leave', 'member');
  mine uuid;
begin
  if early is not null then return early; end if;
  update public.session_members set left_at = now(), role = 'guest'
  where session_id = p_session and user_id = p_user and role <> 'display' and left_at is null
  returning id into mine;
  if mine is null then return private.fail('NOT_FOUND'); end if;
  perform private.drop_reservations(p_session, mine);
  return private.finish(p_session, p_user, p_command, 'leave');
end $$;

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
    'queue', private.queue_json(s.id),
    'playback', private.playback_json(s.id),
    'channelTopic', private.topic(s.id, s.channel_epoch)));
end $$;

------------------------------------------------------------------- reservations

create function public.cmd_reserve_song(
  p_user uuid, p_command uuid, p_session uuid, p_song uuid
) returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  early jsonb := private.open_command(p_session, p_user, p_command, 'reserve', 'member');
  s public.karaoke_sessions;
  singer uuid;
  is_host boolean;
  waiting int;
  item uuid;
begin
  if early is not null then return early; end if;
  select * into s from public.karaoke_sessions where id = p_session;
  is_host := private.refusal(s, p_user, 'host') is null;
  -- Someone using the TV's own browser as a phone reserves as a person.
  select m.id into singer from public.session_members m
  where m.session_id = p_session and m.user_id = p_user and m.removed_at is null and m.left_at is null
  order by m.role = 'display' limit 1;

  if not is_host then
    if s.reservations_locked then return private.fail('RESERVATIONS_LOCKED'); end if;
    -- The song someone is singing now does not count.
    if (select count(*) from public.queue_items i where i.member_id = singer and i.status = 'queued')
       >= s.max_active_per_guest then
      return private.fail('RESERVATION_LIMIT_REACHED',
        jsonb_build_object('limit', s.max_active_per_guest));
    end if;
  end if;
  if not s.allow_duplicate_songs and exists (
    select 1 from public.queue_items i
    where i.session_id = p_session and i.song_id = p_song and i.status in ('queued', 'playing')
  ) then return private.fail('DUPLICATE_SONG'); end if;
  if not exists (select 1 from private.available_songs a where a.id = p_song) then
    return private.fail('SONG_UNAVAILABLE');
  end if;

  select count(*) into waiting from public.queue_items i
  where i.session_id = p_session and i.status = 'queued';
  if waiting >= (select max_queue from private.room_limits(p_session)) then
    return private.fail('QUEUE_FULL');
  end if;
  insert into public.queue_items (session_id, song_id, member_id, position)
  values (p_session, p_song, singer, waiting + 1)
  returning id into item;
  return private.finish(p_session, p_user, p_command, 'reserve',
    jsonb_build_object('itemId', item, 'position', waiting + 1));
end $$;

create function public.cmd_cancel_item(
  p_user uuid, p_command uuid, p_session uuid, p_item uuid
) returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  early jsonb := private.open_command(p_session, p_user, p_command, 'cancel', 'member');
  s public.karaoke_sessions;
  item public.queue_items;
begin
  if early is not null then return early; end if;
  select * into item from public.queue_items where id = p_item and session_id = p_session;
  if item.id is null then return private.fail('NOT_FOUND'); end if;
  if not exists (select 1 from public.session_members m where m.id = item.member_id and m.user_id = p_user) then
    select * into s from public.karaoke_sessions where id = p_session;
    if private.refusal(s, p_user, 'host') is not null then return private.fail('HOST_ONLY'); end if;
  end if;
  if item.status <> 'queued' then return private.fail('ITEM_NOT_QUEUED'); end if;
  update public.queue_items set status = 'removed', position = null where id = item.id;
  perform private.renumber_queue(p_session);
  return private.finish(p_session, p_user, p_command, 'cancel');
end $$;

-- Puts a song directly after another one, or first when p_after is null. Naming
-- a neighbour instead of a number stays right when the queue has just changed.
create function public.cmd_move_item(
  p_user uuid, p_command uuid, p_session uuid, p_item uuid, p_after uuid
) returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  early jsonb := private.open_command(p_session, p_user, p_command, 'move', 'host');
  item public.queue_items;
  neighbour public.queue_items;
begin
  if early is not null then return early; end if;
  if p_item = p_after then return private.fail('INVALID_INPUT'); end if;
  select * into item from public.queue_items where id = p_item and session_id = p_session;
  if item.id is null then return private.fail('NOT_FOUND'); end if;
  if item.status <> 'queued' then return private.fail('ITEM_NOT_QUEUED'); end if;
  if p_after is not null then
    select * into neighbour from public.queue_items where id = p_after and session_id = p_session;
    if neighbour.id is null then return private.fail('NOT_FOUND'); end if;
    if neighbour.status <> 'queued' then return private.fail('ITEM_NOT_QUEUED'); end if;
  end if;

  update public.queue_items i set position = o.place
  from (
    select q.id, row_number() over (order by
      case when q.id = item.id then coalesce(neighbour.position, 0) else q.position end,
      q.id = item.id) as place
    from public.queue_items q where q.session_id = p_session and q.status = 'queued'
  ) o
  where i.id = o.id and i.position <> o.place;
  return private.finish(p_session, p_user, p_command, 'move');
end $$;

---------------------------------------------------------------------- advancing

/*
  Ends the current song and starts the next. Every caller names the playback it
  believes is current. If that is no longer so, nothing happens, so the song
  ending and the host skipping at the same moment move the queue on only once.

  p_reason: completed  the song reached its end            (TV)
            failed     the TV could not play it            (TV)
            start      the TV is idle and songs are waiting (TV)
            skipped    a person ends it early              (host)
            resume     a person goes on after failures     (host)
*/
create function public.cmd_advance(
  p_user uuid, p_command uuid, p_session uuid, p_expected uuid, p_reason text, p_played_ms int
) returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  early jsonb;
  s public.karaoke_sessions;
  now_playing public.session_playback;
  upcoming public.queue_items;
  source uuid;
  changed boolean := false;
begin
  if p_reason is null or p_reason not in ('completed', 'failed', 'start', 'skipped', 'resume') then
    return private.fail('INVALID_INPUT');
  end if;
  early := private.open_command(p_session, p_user, p_command, 'advance',
    case when p_reason in ('skipped', 'resume') then 'host' else 'display' end);
  if early is not null then return early; end if;

  select * into s from public.karaoke_sessions where id = p_session;
  select * into now_playing from public.session_playback where session_id = p_session;
  if now_playing.playback_id is distinct from p_expected then
    -- Someone else was first. The caller gets the present state, not an error.
    return jsonb_build_object('ok', true, 'revision', s.revision,
      'data', jsonb_build_object('changed', false, 'playbackId', now_playing.playback_id));
  end if;
  if now_playing.playback_id is null and p_reason not in ('start', 'resume') then
    return private.fail('NOTHING_PLAYING');
  end if;
  if now_playing.playback_id is not null and p_reason in ('start', 'resume') then
    return private.fail('ALREADY_PLAYING');
  end if;
  if p_reason = 'start' and now_playing.consecutive_failures >= 3 then
    return private.fail('PLAYBACK_STALLED');
  end if;

  if now_playing.playback_id is not null then
    update public.playbacks
    set status = p_reason, ended_at = now(), played_ms = p_played_ms
    where id = now_playing.playback_id;
    update public.queue_items set
      status = case p_reason when 'completed' then 'done' else p_reason end,
      fail_reason = case when p_reason = 'failed' then 'playback' end
    where session_id = p_session and status = 'playing';
    now_playing.problem_item_id := case when p_reason = 'failed' then
      (select queue_item_id from public.playbacks where id = now_playing.playback_id) end;
    now_playing.playback_id := null;
    changed := true;
  end if;
  now_playing.consecutive_failures :=
    case when p_reason = 'failed' then now_playing.consecutive_failures + 1
         when p_reason = 'start' then now_playing.consecutive_failures else 0 end;

  if p_reason = 'resume' then now_playing.problem_item_id := null; end if;

  -- After three failures in a row the fault is probably not the songs. Stop, so
  -- that a broken connection does not use up everyone's reservations.
  if now_playing.consecutive_failures < 3 then
    loop
      select * into upcoming from public.queue_items
      where session_id = p_session and status = 'queued' order by position limit 1;
      exit when upcoming.id is null;
      changed := true;
      select a.source_id into source from private.available_songs a where a.id = upcoming.song_id;
      if source is not null then
        update public.queue_items set status = 'playing', position = null where id = upcoming.id;
        insert into public.playbacks (session_id, queue_item_id, song_id, media_source_id, singer_name)
        select p_session, upcoming.id, upcoming.song_id, source, m.display_name
        from public.session_members m where m.id = upcoming.member_id
        returning id into now_playing.playback_id;
        exit;
      end if;
      -- Withdrawn since it was reserved. Say so, and try the one after it.
      update public.queue_items set status = 'failed', position = null, fail_reason = 'unavailable'
      where id = upcoming.id;
      now_playing.problem_item_id := upcoming.id;
    end loop;
    perform private.renumber_queue(p_session);
  end if;

  if not changed and p_reason <> 'resume' then
    return jsonb_build_object('ok', true, 'revision', s.revision,
      'data', jsonb_build_object('changed', false, 'playbackId', null));
  end if;
  update public.session_playback set
    playback_id = now_playing.playback_id,
    consecutive_failures = now_playing.consecutive_failures,
    problem_item_id = now_playing.problem_item_id
  where session_id = p_session;
  return private.finish(p_session, p_user, p_command, 'advance',
    jsonb_build_object('changed', true, 'playbackId', now_playing.playback_id));
end $$;

grant execute on function
  public.cmd_reserve_song, public.cmd_cancel_item, public.cmd_move_item, public.cmd_advance
to service_role;
