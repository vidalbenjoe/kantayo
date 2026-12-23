-- The TV player: where media comes from, who may play it, and how a host
-- controls it. Design: docs/player.md.

---------------------------------------------------------------- media and sources

-- Private: the server signs a short-lived address for the one screen that plays.
insert into storage.buckets (id, name, public, allowed_mime_types)
values ('media', 'media', false, '{video/mp4,video/webm}')
on conflict (id) do nothing;

create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  media_source_id uuid not null references public.media_sources on delete cascade,
  kind text not null check (kind in ('video')),
  bucket text not null default 'media',
  path text not null check (char_length(path) between 1 and 500),
  mime_type text not null check (mime_type in ('video/mp4', 'video/webm')),
  bytes bigint not null check (bytes > 0),
  created_at timestamptz not null default now(),
  unique (media_source_id, kind)
);
alter table public.media_assets enable row level security;

create table public.system_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.system_settings enable row level security;

-- Off by the owner's decision (D6). YouTube forbids charging users to watch
-- embedded videos, so this may never be on while Kantayo sells access.
insert into public.system_settings (key, value) values ('youtube_enabled', 'false');

alter table public.media_sources drop constraint media_sources_provider_check;
alter table public.media_sources
  add constraint media_sources_provider_check check (provider in ('storage', 'youtube')),
  -- A YouTube video always contains its own lyrics, and is named by its id.
  add constraint media_sources_youtube_check check (
    provider <> 'youtube'
    or (mode = 'embedded_lyrics_video' and coalesce(external_ref ~ '^[A-Za-z0-9_-]{11}$', false)));
alter table public.rights_records drop constraint rights_records_basis_check;
alter table public.rights_records add constraint rights_records_basis_check
  check (basis in ('owned', 'commissioned', 'licensed', 'public_domain', 'platform_embed'));

-- Whether the player can play a source today. Native audio follows in Phase 7.
create function private.is_playable(m public.media_sources)
returns boolean language sql stable set search_path = ''
as $$
  select m.status = 'ready' and m.mode = 'embedded_lyrics_video' and case m.provider
    when 'storage' then exists (
      select 1 from public.media_assets a where a.media_source_id = m.id and a.kind = 'video')
    when 'youtube' then coalesce(
      (select s.value = 'true' from public.system_settings s where s.key = 'youtube_enabled'), false)
    else false end
$$;

create or replace view private.available_songs as
select s.*, source.id as source_id, source.duration_ms
from public.songs s
cross join lateral (
  select m.id, m.duration_ms
  from public.media_sources m
  join public.rights_records r on r.id = m.rights_record_id
  where m.song_id = s.id and private.is_playable(m) and private.rights_are_current(r)
  order by m.priority, m.id
  limit 1
) source
where s.status = 'published';

---------------------------------------------------------------- what plays, and how

alter table public.session_playback
  -- What the host wants
  add column desired_status text not null default 'playing' check (desired_status in ('playing', 'paused')),
  add column seek_to_ms int not null default 0 check (seek_to_ms >= 0),
  add column seek_seq int not null default 0,
  add column volume smallint not null default 80 check (volume between 0 and 100),
  add column muted boolean not null default false,
  -- What the TV last said
  add column reported_status text not null default 'loading'
    check (reported_status in ('loading', 'playing', 'paused', 'buffering', 'blocked')),
  add column position_ms int not null default 0 check (position_ms >= 0),
  add column position_reported_at timestamptz not null default now(),
  -- The one screen that may play
  add column player_lease_id uuid,
  add column player_epoch int not null default 0,
  add column player_last_seen_at timestamptz;

-- Every song starts from the beginning and plays, whatever the last one did.
-- Volume belongs to the room, so it stays.
create function private.reset_transport()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.playback_id is distinct from old.playback_id then
    new.desired_status := 'playing';
    new.reported_status := 'loading';
    new.position_ms := 0;
    new.position_reported_at := now();
  end if;
  return new;
end $$;
create trigger reset_transport before update on public.session_playback
  for each row execute function private.reset_transport();

create function private.player_is_online(p public.session_playback)
returns boolean language sql stable set search_path = ''
as $$ select p.player_lease_id is not null and coalesce(p.player_last_seen_at > now() - interval '40 seconds', false) $$;

create or replace function private.playback_json(p_session uuid)
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'playbackId', p.playback_id,
    'item', (select private.item_json(i) from public.queue_items i
             join public.playbacks b on b.queue_item_id = i.id where b.id = p.playback_id),
    'durationMs', (select m.duration_ms from public.media_sources m
                   join public.playbacks b on b.media_source_id = m.id where b.id = p.playback_id),
    -- Too many songs failed in a row, so a person must decide to go on.
    'stalled', p.playback_id is null and p.consecutive_failures >= 3,
    'problem', (select jsonb_build_object('title', s.title, 'reason', i.fail_reason)
                from public.queue_items i join public.songs s on s.id = i.song_id
                where i.id = p.problem_item_id),
    'desiredStatus', p.desired_status, 'seekToMs', p.seek_to_ms, 'seekSeq', p.seek_seq,
    'volume', p.volume, 'muted', p.muted,
    'reportedStatus', p.reported_status,
    'positionMs', p.position_ms, 'positionReportedAt', p.position_reported_at,
    'playerEpoch', p.player_epoch, 'playerOnline', private.player_is_online(p))
  from public.session_playback p where p.session_id = p_session
$$;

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
    when p_type in ('control', 'claim-player') then '{playback}'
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

---------------------------------------------------------------------- the player

create function private.holds_lease(p_session uuid, p_lease uuid)
returns boolean language sql stable set search_path = ''
as $$
  select exists (select 1 from public.session_playback p
    where p.session_id = p_session and p.player_lease_id = p_lease)
$$;

-- Makes one browser tab the only player. Another one is replaced only when it
-- has been silent for a while, or when somebody asks for it.
create function public.cmd_claim_player(
  p_user uuid, p_command uuid, p_session uuid, p_lease uuid, p_takeover boolean
) returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  early jsonb := private.open_command(p_session, p_user, p_command, 'claim-player', 'display');
  p public.session_playback;
begin
  if early is not null then return early; end if;
  select * into p from public.session_playback where session_id = p_session;
  if p.player_lease_id is distinct from p_lease and private.player_is_online(p) and not p_takeover then
    return jsonb_build_object('ok', true,
      'revision', (select revision from public.karaoke_sessions where id = p_session),
      'data', jsonb_build_object('granted', false, 'epoch', p.player_epoch));
  end if;
  update public.session_playback set
    player_epoch = player_epoch + (player_lease_id is distinct from p_lease)::int,
    player_lease_id = p_lease, player_last_seen_at = now()
  where session_id = p_session
  returning * into p;
  return private.finish(p_session, p_user, p_command, 'claim-player',
    jsonb_build_object('granted', true, 'epoch', p.player_epoch));
end $$;

-- The TV says what it is doing. Changes are announced; a position alone is not,
-- because phones work it out from the time that has passed.
create function public.report_playback(
  p_user uuid, p_session uuid, p_lease uuid, p_playback uuid, p_status text, p_position_ms int
) returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  s public.karaoke_sessions;
  p public.session_playback;
  refused text;
  was_online boolean;
  expected_ms bigint;
  is_news boolean;
begin
  select * into s from public.karaoke_sessions where id = p_session for update;
  refused := private.refusal(s, p_user, 'display');
  if refused is not null then return private.fail(refused); end if;
  if not private.holds_lease(p_session, p_lease) then return private.fail('LEASE_LOST'); end if;

  select * into p from public.session_playback where session_id = p_session;
  was_online := private.player_is_online(p);
  update public.session_members set last_seen_at = now()
  where session_id = p_session and user_id = p_user and role = 'display';

  -- A late report about an earlier song only proves that the TV is there.
  if p_playback is not null and p_playback is not distinct from p.playback_id then
    expected_ms := p.position_ms + case when p.reported_status = 'playing'
      then extract(epoch from now() - p.position_reported_at) * 1000 else 0 end;
    is_news := p_status <> p.reported_status or abs(expected_ms - p_position_ms) > 3000;
    update public.session_playback set player_last_seen_at = now(),
      reported_status = p_status, position_ms = p_position_ms, position_reported_at = now()
    where session_id = p_session;
  else
    is_news := false;
    update public.session_playback set player_last_seen_at = now() where session_id = p_session;
  end if;

  if is_news or not was_online then
    update public.karaoke_sessions set revision = revision + 1 where id = p_session returning * into s;
    perform private.announce(private.topic(s.id, s.channel_epoch), 'state.changed', s.revision,
      jsonb_build_object('playback', private.playback_json(s.id)));
  end if;
  return jsonb_build_object('ok', true, 'revision', s.revision, 'data', '{}'::jsonb);
end $$;

-- What a host may do to the song. Names the playback it means, like advancing,
-- so that a late "restart" cannot restart the next song.
create function public.cmd_control_playback(
  p_user uuid, p_command uuid, p_session uuid, p_playback uuid, p_action text, p_value int
) returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  early jsonb := private.open_command(p_session, p_user, p_command, 'control', 'host');
  p public.session_playback;
begin
  if early is not null then return early; end if;
  select * into p from public.session_playback where session_id = p_session;

  if p_action in ('play', 'pause', 'restart', 'seek') then
    if p.playback_id is null then return private.fail('NOTHING_PLAYING'); end if;
    if p.playback_id is distinct from p_playback then
      return jsonb_build_object('ok', true,
        'revision', (select revision from public.karaoke_sessions where id = p_session),
        'data', '{"changed": false}'::jsonb);
    end if;
  end if;

  update public.session_playback set
    desired_status = case p_action when 'pause' then 'paused' when 'play' then 'playing'
      when 'restart' then 'playing' else desired_status end,
    seek_seq = seek_seq + (p_action in ('restart', 'seek'))::int,
    seek_to_ms = case p_action when 'restart' then 0 when 'seek' then p_value else seek_to_ms end,
    volume = case when p_action = 'setVolume' then p_value else volume end,
    -- Turning the volume up also ends muting, as on any remote.
    muted = case when p_action = 'mute' then true
      when p_action = 'unmute' or (p_action = 'setVolume' and p_value > 0) then false else muted end
  where session_id = p_session;
  return private.finish(p_session, p_user, p_command, 'control', '{"changed": true}');
end $$;

-- Where to find the current song's media. Only for the screen that plays it.
create function public.get_player_media(
  p_user uuid, p_session uuid, p_lease uuid, p_playback uuid
) returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  s public.karaoke_sessions;
  refused text;
  media jsonb;
begin
  select * into s from public.karaoke_sessions where id = p_session;
  refused := private.refusal(s, p_user, 'display');
  if refused is not null then return private.fail(refused); end if;
  if not private.holds_lease(p_session, p_lease) then return private.fail('LEASE_LOST'); end if;

  select jsonb_build_object('provider', m.provider, 'externalRef', m.external_ref,
    'durationMs', m.duration_ms, 'bucket', a.bucket, 'path', a.path, 'mimeType', a.mime_type)
  into media
  from public.session_playback p
  join public.playbacks b on b.id = p.playback_id
  join public.media_sources m on m.id = b.media_source_id
  join public.rights_records r on r.id = m.rights_record_id
  left join public.media_assets a on a.media_source_id = m.id and a.kind = 'video'
  where p.session_id = p_session and p.playback_id = p_playback
    and private.is_playable(m) and private.rights_are_current(r);
  if media is null then return private.fail('SONG_UNAVAILABLE'); end if;
  return jsonb_build_object('ok', true, 'data', media);
end $$;

-- Advancing keeps its rules. What is new: the TV's own reasons need the lease,
-- so that a forgotten second tab cannot start or end songs.
alter function public.cmd_advance(uuid, uuid, uuid, uuid, text, int) set schema private;
create function public.cmd_advance(
  p_user uuid, p_command uuid, p_session uuid, p_expected uuid, p_reason text, p_played_ms int, p_lease uuid
) returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  s public.karaoke_sessions;
begin
  select * into s from public.karaoke_sessions where id = p_session for update;
  if p_reason in ('completed', 'failed', 'start')
     and private.refusal(s, p_user, 'display') is null
     and not private.holds_lease(p_session, p_lease) then
    return private.fail('LEASE_LOST');
  end if;
  return private.cmd_advance(p_user, p_command, p_session, p_expected, p_reason, p_played_ms);
end $$;

revoke execute on function private.cmd_advance from service_role;
grant execute on function
  public.cmd_claim_player, public.report_playback, public.cmd_control_playback,
  public.get_player_media, public.cmd_advance
to service_role;
