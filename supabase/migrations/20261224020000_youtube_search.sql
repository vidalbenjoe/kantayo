-- Searching YouTube from a room. Google allows few searches a day for all of
-- Kantayo together, so results are kept and shared. See ADR-0016.

-- Songs from YouTube get numbers of their own. Otherwise every search would use
-- up fifteen of the short numbers that singers remember.
create sequence public.linked_song_numbers as int start 100000001 owned by public.songs.song_number;

create or replace function private.keep_song_number()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.song_number <> old.song_number then
    raise exception 'A song number can never change';
  end if;
  -- Entering the songbook is the one moment to receive a real number.
  if old.status = 'linked' and new.status = 'published' and old.song_number > 100000000 then
    new.song_number := nextval('public.song_numbers');
  end if;
  new.updated_at := now();
  return new;
end $$;

create table public.youtube_searches (
  -- The words, tidied, so that small differences share an answer
  key text primary key check (char_length(key) between 1 and 200),
  video_ids text[] not null,
  searched_at timestamptz not null default now()
);
alter table public.youtube_searches enable row level security;

create or replace function public.add_youtube_song(p_video text, p_title text, p_channel text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  rights uuid;
  song uuid;
begin
  -- Two guests may paste the same new link at once.
  perform pg_advisory_xact_lock(hashtextextended('youtube:' || p_video, 0));
  select song_id into song from public.media_sources
  where provider = 'youtube' and external_ref = p_video;
  if song is null then
    select id into rights from public.rights_records
    where basis = 'platform_embed' and licensor = 'YouTube' order by created_at limit 1;
    if rights is null then
      insert into public.rights_records (licensor, basis, reference, valid_from)
      values ('YouTube', 'platform_embed',
        'Embedded player under https://developers.google.com/youtube/terms. Free use only, see ADR-0016', '2026-01-01')
      returning id into rights;
    end if;
    insert into public.songs (song_number, title, artist, language, status)
    values (nextval('public.linked_song_numbers'), left(p_title, 200), left(p_channel, 200), 'und', 'linked')
    returning id into song;
    insert into public.media_sources (song_id, provider, mode, external_ref, rights_record_id, status)
    values (song, 'youtube', 'embedded_lyrics_video', p_video, rights, 'ready');
  else
    update public.songs set title = left(p_title, 200), artist = left(p_channel, 200)
    where id = song and status = 'linked';
  end if;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('song', private.youtube_song(p_video)));
end $$;

-- In YouTube's order, without videos that the owner has taken away
create function private.youtube_songs(p_videos text[])
returns jsonb language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(found.song order by found.place) filter (where found.song is not null), '[]')
  from (select private.youtube_song(video) as song, place
        from unnest(p_videos) with ordinality as v (video, place)) found
$$;

-- Google counts a day from midnight in California.
create function private.youtube_day()
returns text language sql stable set search_path = ''
as $$ select to_char(now() at time zone 'America/Los_Angeles', 'YYYY-MM-DD') $$;

-- Saved results, or null when Google must be asked. Asking counts at once, so
-- that a burst of searches cannot slip past the limit.
create function public.begin_youtube_search(p_user uuid, p_session uuid, p_query text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  s public.karaoke_sessions;
  refused text;
  blocked int;
  words text := left(private.search_key(p_query), 200);
  saved text[];
  day_bucket text := 'youtube-search:day:' || private.youtube_day();
  room_bucket text := 'youtube-search:room:' || p_session || ':' || private.youtube_day();
begin
  select * into s from public.karaoke_sessions where id = p_session;
  refused := private.refusal(s, p_user, 'member');
  if refused is not null then return private.fail(refused); end if;
  if not coalesce((select value = 'true' from public.system_settings where key = 'youtube_enabled'), false) then
    return private.fail('YOUTUBE_OFF');
  end if;
  if words = '' then return private.fail('INVALID_INPUT'); end if;
  blocked := private.seconds_blocked('youtube-search:user:' || p_user, 10, '1 minute');
  if blocked > 0 then return private.rate_limited(blocked); end if;
  perform private.count_hit('youtube-search:user:' || p_user, '1 minute');

  select video_ids into saved from public.youtube_searches
  where key = words and searched_at > now() - interval '7 days';
  if found then
    return jsonb_build_object('ok', true, 'data', jsonb_build_object('songs', private.youtube_songs(saved)));
  end if;

  perform pg_advisory_xact_lock(hashtextextended('youtube-search', 0));
  -- A few of Google's 100 stay in reserve. One room may not use up everyone's.
  if private.seconds_blocked(day_bucket, 95, '2 days') > 0
     or private.seconds_blocked(room_bucket, 40, '2 days') > 0 then
    return private.fail('YOUTUBE_SEARCH_LIMIT');
  end if;
  perform private.count_hit(day_bucket, '2 days');
  perform private.count_hit(room_bucket, '2 days');
  return jsonb_build_object('ok', true, 'data', '{"songs": null}'::jsonb);
end $$;

-- Keeps what Google found, and forgets what is a month old, as YouTube asks.
create function public.save_youtube_search(p_query text, p_videos jsonb)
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

  delete from public.youtube_searches where searched_at < now() - interval '30 days';
  delete from public.songs where id in (
    select s.id from public.songs s
    where s.status = 'linked' and s.updated_at < now() - interval '30 days'
      and not exists (select 1 from public.queue_items i where i.song_id = s.id)
    limit 200);
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('songs', private.youtube_songs(ids)));
end $$;

-- Google may say that the day is over before our own count does.
create function public.end_youtube_search_day()
returns void language sql volatile security definer set search_path = ''
as $$
  insert into public.rate_limits (bucket, count) values ('youtube-search:day:' || private.youtube_day(), 95)
  on conflict (bucket) do update set count = greatest(public.rate_limits.count, 95)
$$;

grant execute on function
  public.begin_youtube_search, public.save_youtube_search, public.end_youtube_search_day
to service_role;
