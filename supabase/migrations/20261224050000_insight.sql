-- Reports, the room monitor, settings and retention. Design: docs/admin.md.

------------------------------------------------------------------------ settings

create function private.setting(p_key text, p_otherwise jsonb)
returns jsonb language sql stable set search_path = ''
as $$ select coalesce((select value from public.system_settings where key = p_key), p_otherwise) $$;

insert into public.system_settings (key, value) values
  ('new_rooms_allowed', 'true'),
  ('songs_per_guest', '3'),
  ('allow_duplicate_songs', 'false')
on conflict (key) do nothing;

-- New rooms start with the rules from the settings. Hosts may change their own.
create function private.apply_room_defaults()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.max_active_per_guest := (private.setting('songs_per_guest', '3') #>> '{}')::smallint;
  new.allow_duplicate_songs := (private.setting('allow_duplicate_songs', 'false') #>> '{}')::boolean;
  return new;
end $$;
create trigger apply_room_defaults before insert on public.karaoke_sessions
  for each row execute function private.apply_room_defaults();

-- Creating a room keeps its rules. What is new: it can be paused for everyone,
-- for example before maintenance. Rooms that are open go on.
alter function public.cmd_create_session(uuid, uuid, text, text) set schema private;
revoke execute on function private.cmd_create_session from service_role;
create function public.cmd_create_session(p_user uuid, p_command uuid, p_name text, p_ip text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
begin
  if private.setting('new_rooms_allowed', 'true') <> 'true' then return private.fail('ROOMS_PAUSED'); end if;
  return private.cmd_create_session(p_user, p_command, p_name, p_ip);
end $$;

-- Editors look after songs. Rooms and settings are for full admins.
create function private.is_full_admin(p_actor uuid)
returns boolean language sql stable set search_path = ''
as $$ select exists (select 1 from public.app_admins a where a.user_id = p_actor and a.role = 'admin') $$;

create function private.settings_json()
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'youtubeEnabled', private.setting('youtube_enabled', 'false') = 'true',
    'newRoomsAllowed', private.setting('new_rooms_allowed', 'true') = 'true',
    'songsPerGuest', private.setting('songs_per_guest', '3'),
    'allowDuplicateSongs', private.setting('allow_duplicate_songs', 'false') = 'true',
    -- Only to look at
    'youtubeSearchesToday', coalesce((select count from public.rate_limits
      where bucket = 'youtube-search:day:' || private.youtube_day()), 0),
    'lastCleanUp', private.setting('last_clean_up', 'null'))
$$;

create function public.admin_get_settings(p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  return private.success(private.settings_json());
end $$;

create function public.admin_save_settings(p_actor uuid, p_changes jsonb)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  names jsonb := '{"youtubeEnabled": "youtube_enabled", "newRoomsAllowed": "new_rooms_allowed",
    "songsPerGuest": "songs_per_guest", "allowDuplicateSongs": "allow_duplicate_songs"}';
  before jsonb := private.settings_json();
  change record;
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  if not private.is_full_admin(p_actor) then return private.fail('FULL_ADMIN_ONLY'); end if;
  for change in select key, value from jsonb_each(p_changes) loop
    if not names ? change.key then return private.fail('INVALID_INPUT'); end if;
    insert into public.system_settings (key, value) values (names ->> change.key, change.value)
    on conflict (key) do update set value = excluded.value, updated_at = now();
  end loop;
  perform private.audit(p_actor, 'settings.update', 'settings', null, jsonb_build_object(
    'before', (select jsonb_object_agg(key, value) from jsonb_each(before) where p_changes ? key),
    'after', p_changes));
  return private.success(private.settings_json());
end $$;

------------------------------------------------------------------------- reports

-- A day of the report is a day in the Philippines.
create function private.day_of(p_time timestamptz)
returns date language sql immutable set search_path = ''
as $$ select (p_time at time zone 'Asia/Manila')::date $$;
create index playbacks_started on public.playbacks (started_at);
create index karaoke_sessions_created on public.karaoke_sessions (created_at);

-- Every song that started in these days, and has finished. The one place that
-- decides what counts, so that all numbers agree.
create function private.report_rows(p_from date, p_to date)
returns table (song_id uuid, media_source_id uuid, session_id uuid, status text, played_ms bigint, day date)
language sql stable set search_path = ''
as $$
  select b.song_id, b.media_source_id, b.session_id, b.status,
    -- A TV that was switched off never told how far it came.
    coalesce(b.played_ms, 0)::bigint, private.day_of(b.started_at)
  from public.playbacks b
  where b.status <> 'active'
    and b.started_at >= (p_from::timestamp at time zone 'Asia/Manila')
    and b.started_at < ((p_to + 1)::timestamp at time zone 'Asia/Manila')
$$;

create function public.admin_report(p_actor uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  return private.success(jsonb_build_object(
    'rooms', (select count(*) from public.karaoke_sessions s
      where s.created_at >= (p_from::timestamp at time zone 'Asia/Manila')
        and s.created_at < ((p_to + 1)::timestamp at time zone 'Asia/Manila')),
    'totals', (select jsonb_build_object('started', count(*),
        'completed', count(*) filter (where r.status = 'completed'),
        'failed', count(*) filter (where r.status = 'failed'),
        'playedMs', coalesce(sum(r.played_ms), 0))
      from private.report_rows(p_from, p_to) r),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'started', d.started) order by d.day), '[]')
      from (select r.day, count(*) as started from private.report_rows(p_from, p_to) r group by r.day) d),
    -- Songs that failed did not get sung, so they do not make a song popular.
    'songs', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'artist', t.artist,
        'started', t.started, 'completed', t.completed, 'failed', t.failed)
        order by t.started - t.failed desc, t.completed desc, t.title, t.id), '[]')
      from (select s.id, s.title, s.artist, count(*) as started,
          count(*) filter (where r.status = 'completed') as completed,
          count(*) filter (where r.status = 'failed') as failed
        from private.report_rows(p_from, p_to) r join public.songs s on s.id = r.song_id
        group by s.id order by count(*) filter (where r.status <> 'failed') desc, 5 desc, s.title, s.id limit 50) t)));
end $$;

-- For licensors: every song, and under which permission it was played.
create function public.admin_usage(p_actor uuid, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  return private.success(jsonb_build_object('rows', (
    select coalesce(jsonb_agg(to_jsonb(u) order by u.licensor, u.title, u.artist, u.number), '[]') from (
      select s.song_number as number, s.title, s.artist, m.provider, m.external_ref as "videoId",
        r.licensor, r.reference, count(*) as started,
        count(*) filter (where p.status = 'completed') as completed,
        count(*) filter (where p.status = 'failed') as failed, sum(p.played_ms) as "playedMs"
      from private.report_rows(p_from, p_to) p
      join public.songs s on s.id = p.song_id
      left join public.media_sources m on m.id = p.media_source_id
      left join public.rights_records r on r.id = m.rights_record_id
      group by s.id, m.id, r.id) u)));
end $$;

-- The latest songs, without who sang them
create function public.admin_history(p_actor uuid, p_from date, p_to date, p_after jsonb, p_limit int)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  answer jsonb;
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  with page as (
    select b.id, b.started_at, b.status, b.played_ms, s.title, s.artist,
      row_number() over (order by b.started_at desc, b.id desc) as place
    from public.playbacks b join public.songs s on s.id = b.song_id
    where b.status <> 'active'
      and b.started_at >= (p_from::timestamp at time zone 'Asia/Manila')
      and b.started_at < ((p_to + 1)::timestamp at time zone 'Asia/Manila')
      and (p_after is null or (b.started_at, b.id) < ((p_after ->> 'at')::timestamptz, (p_after ->> 'id')::uuid))
    order by b.started_at desc, b.id desc limit p_limit + 1
  )
  select jsonb_build_object(
    'songs', coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'artist', artist,
      'at', started_at, 'status', status, 'playedMs', played_ms) order by place) filter (where place <= p_limit), '[]'),
    'next', case when count(*) > p_limit then (
      select jsonb_build_object('at', started_at, 'id', id) from page where place = p_limit) end)
  into answer from page;
  return private.success(answer);
end $$;

---------------------------------------------------------------------- open rooms

-- Rooms with a TV come first, as the others are mostly over. Without PINs, names
-- of people, or the room's own name, which may be a family's.
create function public.admin_list_rooms(p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  return private.success(jsonb_build_object(
    'total', (select count(*) from public.karaoke_sessions s where private.is_open(s)),
    'rooms', (select coalesce(jsonb_agg(r.room order by r.tv_online desc, r.last_activity_at desc), '[]') from (
      select s.last_activity_at, private.player_is_online(p) as tv_online, jsonb_build_object('id', s.id, 'createdAt', s.created_at,
        'lastActivityAt', s.last_activity_at,
        'people', (select count(*) from public.session_members m where m.session_id = s.id
          and m.role <> 'display' and m.left_at is null and m.removed_at is null),
        'waiting', (select count(*) from public.queue_items i where i.session_id = s.id and i.status = 'queued'),
        'playing', (select g.title from public.playbacks b join public.songs g on g.id = b.song_id
          where b.id = p.playback_id),
        'tvOnline', private.player_is_online(p)) as room
      from public.karaoke_sessions s join public.session_playback p on p.session_id = s.id
      where private.is_open(s) order by 2 desc, s.last_activity_at desc limit 100) r)));
end $$;

create function public.admin_end_room(p_actor uuid, p_session uuid)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  s public.karaoke_sessions;
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  if not private.is_full_admin(p_actor) then return private.fail('FULL_ADMIN_ONLY'); end if;
  select * into s from public.karaoke_sessions where id = p_session for update;
  if s.id is null then return private.fail('NOT_FOUND'); end if;
  -- Ending twice is the same as ending once.
  if private.is_open(s) then
    perform private.end_session(p_session);
    perform private.finish(p_session, p_actor, gen_random_uuid(), 'end');
    perform private.audit(p_actor, 'room.end', 'room', p_session);
  end if;
  return private.success('{}');
end $$;

----------------------------------------------------------------------- retention

-- Songs from YouTube that nobody uses any more. Sung ones stay for the reports.
create function private.forget_linked_songs()
returns int language plpgsql volatile set search_path = ''
as $$
declare
  forgotten int;
begin
  delete from public.songs where id in (
    select s.id from public.songs s
    where s.status = 'linked' and s.updated_at < now() - interval '30 days'
      and not exists (select 1 from public.queue_items i where i.song_id = s.id)
      and not exists (select 1 from public.playbacks b where b.song_id = s.id)
      and not exists (select 1 from public.favorites f where f.song_id = s.id)
    limit 500);
  get diagnostics forgotten = row_count;
  return forgotten;
end $$;

create or replace function public.save_youtube_search(p_query text, p_videos jsonb)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  words text := left(private.search_key(p_query), 200);
  video record;
  ids text[];
begin
  select coalesce(array_agg(v ->> 'videoId' order by place), '{}') into ids
  from jsonb_array_elements(p_videos) with ordinality as x (v, place);
  -- Always in the same order, so that two searches cannot wait for each other
  for video in
    select v ->> 'videoId' as id, v ->> 'title' as title, v ->> 'channel' as channel
    from jsonb_array_elements(p_videos) v order by 1
  loop
    perform public.add_youtube_song(video.id, video.title, video.channel);
  end loop;
  insert into public.youtube_searches (key, video_ids) values (words, ids)
  on conflict (key) do update set video_ids = excluded.video_ids, searched_at = now();
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('songs', private.youtube_songs(ids)));
end $$;

-- Once a day. In small portions, so that no table is locked for long: what is
-- left over waits for the next day. The rules are in docs/database-design.md.
create function private.run_daily_clean_up()
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  old_rooms uuid[];
  old_users uuid[];
  counts jsonb := '{}';
  n int;
begin
  -- People and queues of rooms that ended 30 days ago. The room itself stays,
  -- without its name, because reports count it.
  select array_agg(id) into old_rooms from (
    select s.id from public.karaoke_sessions s
    where s.status = 'ended' and s.ended_at < now() - interval '30 days'
      and exists (select 1 from public.session_members m where m.session_id = s.id)
    order by s.ended_at limit 2000) o;
  delete from public.session_playback where session_id = any (old_rooms);
  delete from public.queue_items where session_id = any (old_rooms);
  delete from public.session_members where session_id = any (old_rooms);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('members', n);
  update public.karaoke_sessions set name = 'Past room' where id = any (old_rooms);

  update public.playbacks set singer_name = ''
  where singer_name <> '' and status <> 'active' and started_at < now() - interval '30 days';
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('singerNames', n);

  -- Browsers that have not been here for 60 days. Accounts with an email
  -- address, and thus admins, are never touched.
  select array_agg(id) into old_users from (
    select u.id from auth.users u
    where u.is_anonymous
      and greatest(u.created_at, u.last_sign_in_at) < now() - interval '60 days'
      and not exists (select 1 from auth.sessions a where a.user_id = u.id
        and greatest(a.created_at, a.updated_at, a.refreshed_at at time zone 'utc') > now() - interval '60 days')
    limit 2000) o;
  delete from public.favorites where user_id = any (old_users);
  delete from auth.users where id = any (old_users);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('anonymousUsers', n);

  delete from public.youtube_searches where searched_at < now() - interval '30 days';
  counts := counts || jsonb_build_object('youtubeSongs', private.forget_linked_songs());

  counts := counts || jsonb_build_object('at', now());
  insert into public.system_settings (key, value) values ('last_clean_up', counts)
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return counts;
end $$;
-- 04:15 in the Philippines, when few people sing
select cron.schedule('kantayo-daily-clean-up', '15 20 * * *', 'select private.run_daily_clean_up()');

-- Uploads that were begun and never finished. The server deletes their files,
-- because only the storage service can, and then says so here.
create function public.admin_take_stale_uploads(p_actor uuid)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  paths jsonb;
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  with gone as (
    delete from public.media_uploads where id in (
      select id from public.media_uploads
      where completed_at is null and created_at < now() - interval '1 day' limit 20 for update skip locked)
    returning path)
  select coalesce(jsonb_agg(path), '[]') into paths from gone;
  return private.success(jsonb_build_object('paths', paths));
end $$;

grant execute on function
  public.cmd_create_session, public.admin_get_settings, public.admin_save_settings,
  public.admin_report, public.admin_usage, public.admin_history,
  public.admin_list_rooms, public.admin_end_room, public.admin_take_stale_uploads
to service_role;
