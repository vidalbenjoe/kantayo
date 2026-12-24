-- YouTube songs during the free beta: some in the songbook, others from a link
-- that a guest pastes. Decision and rules: ADR-0016. Before anything is sold,
-- YouTube must be off or free for everyone.
update public.system_settings set value = 'true', updated_at = now() where key = 'youtube_enabled';

-- 'linked' songs came from a guest. They can be reserved, but are not in the
-- songbook, where only the owner decides what appears.
alter table public.songs drop constraint songs_status_check;
alter table public.songs add constraint songs_status_check
  check (status in ('draft', 'published', 'linked', 'archived'));

-- YouTube tells its length only to the player.
alter table public.media_sources
  alter column duration_ms drop not null,
  add constraint media_sources_duration_known check (provider = 'youtube' or duration_ms is not null);
create unique index media_sources_one_per_video on public.media_sources (external_ref) where provider = 'youtube';

create or replace view private.available_songs as
select s.*, source.id as source_id, source.duration_ms, source.provider
from public.songs s
cross join lateral (
  select m.id, m.duration_ms, m.provider
  from private.playable_sources m
  join public.rights_records r on r.id = m.rights_record_id
  where m.song_id = s.id and private.rights_are_current(r)
  order by m.priority, m.id
  limit 1
) source
where s.status in ('published', 'linked');

create or replace function private.song_json(a private.available_songs)
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'id', a.id, 'number', a.song_number, 'title', a.title, 'artist', a.artist,
    'language', a.language, 'year', a.release_year, 'explicit', a.is_explicit,
    'durationMs', a.duration_ms, 'isYouTube', a.provider = 'youtube',
    'genre', (select name from public.genres where id = a.genre_id))
$$;

-- As before, except that linked songs do not appear in the list.
-- Its search setting is known only after the extension has been used once.
do $$ begin perform extensions.similarity('a', 'a'); end $$;
create or replace function public.search_songs(
  p_ip text, p_query text, p_genre text, p_language text, p_after jsonb, p_limit int
) returns jsonb language plpgsql volatile security definer
set search_path = '' set pg_trgm.word_similarity_threshold = 0.4
as $$
declare
  -- Generous, because everyone at a party shares one home address.
  blocked int := private.seconds_blocked('search:ip:' || p_ip, 600, '1 minute');
  key text := private.search_key(coalesce(p_query, ''));
  digits text := case when key ~ '^[0-9]{1,9}$' then key end;
  words text[];
  wanted_genre smallint := (select id from public.genres where slug = p_genre);
  after_rank int := coalesce((p_after ->> 'rank')::int, 1001);
  after_title text := coalesce(p_after ->> 'title', '');
  after_number int := coalesce((p_after ->> 'number')::int, 0);
  answer jsonb;
begin
  if blocked > 0 then return private.rate_limited(blocked); end if;
  perform private.count_hit('search:ip:' || p_ip, '1 minute');

  if (p_genre is not null and wanted_genre is null)
     -- Only symbols: there is nothing to look for, so show nothing.
     or (key = '' and coalesce(p_query, '') !~ '^\s*$') then
    return jsonb_build_object('ok', true, 'data', '{"songs": [], "next": null}'::jsonb);
  end if;

  if key = '' then
    with page as (
      select a as song, a.title_key, a.song_number,
        row_number() over (order by a.title_key, a.song_number) as place
      from private.available_songs a
      where a.status = 'published' and (a.title_key, a.song_number) > (after_title collate "C", after_number)
        and (wanted_genre is null or a.genre_id = wanted_genre)
        and (p_language is null or a.language = p_language)
      order by a.title_key, a.song_number
      limit p_limit + 1
    )
    select jsonb_build_object(
      'songs', coalesce(jsonb_agg(private.song_json(song) order by place)
        filter (where place <= p_limit), '[]'),
      'next', case when count(*) > p_limit then (
        select jsonb_build_object('rank', 0, 'title', title_key, 'number', song_number)
        from page where place = p_limit) end)
    into answer from page;
    return jsonb_build_object('ok', true, 'data', answer);
  end if;

  select array_agg('% ' || word || '%') into words from regexp_split_to_table(key, ' ') word;

  with matched as (
    -- Songs that contain the words. Plain comparisons, so this is quick.
    select s.id, s.title_key, s.song_number,
      case
        when s.song_number::text = digits then 1000
        when s.title_key = key then 900
        when s.title_key like key || '%' then 800
        when s.song_number::text like digits || '%' then 700
        else 600
      end as rank
    from public.songs s
    where s.status = 'published'
      and (' ' || s.search_text like all (words) or s.song_number::text like digits || '%')
      and (wanted_genre is null or s.genre_id = wanted_genre)
      and (p_language is null or s.language = p_language)
      and exists (select 1 from private.available_songs a where a.id = s.id)
  ), alike as (
    select s.id, s.title_key, s.song_number,
      -- How well the words fit, then how much of the whole title they cover
      (extensions.word_similarity(key, s.search_text) * 300
        + extensions.similarity(key, s.title_key) * 200)::int as rank
    from public.songs s
    where not exists (select 1 from matched)
      and s.status = 'published'
      and key operator(extensions.<%) s.search_text
      and (wanted_genre is null or s.genre_id = wanted_genre)
      and (p_language is null or s.language = p_language)
      and exists (select 1 from private.available_songs a where a.id = s.id)
  ), page as (
    select f.*, row_number() over (order by rank desc, title_key, song_number) as place
    from (select * from matched union all select * from alike) f
    where rank < after_rank
      or (rank = after_rank
          and (title_key, song_number) > (after_title collate "C", after_number))
    order by rank desc, title_key, song_number
    limit p_limit + 1
  )
  select jsonb_build_object(
    'songs', coalesce(jsonb_agg(private.song_json(a) order by p.place)
      filter (where p.place <= p_limit), '[]'),
    'next', case when count(*) > p_limit then (
      select jsonb_build_object('rank', rank, 'title', title_key, 'number', song_number)
      from page where place = p_limit) end)
  into answer
  from page p join private.available_songs a on a.id = p.id;

  return jsonb_build_object('ok', true, 'data', answer);
end $$;

create or replace function public.get_catalog_filters()
returns jsonb language sql stable security definer set search_path = ''
as $$
  with available as (select genre_id, language from private.available_songs where status = 'published')
  select jsonb_build_object('ok', true, 'data', jsonb_build_object(
    'genres', (
      select coalesce(jsonb_agg(jsonb_build_object('slug', g.slug, 'name', g.name)
        order by g.sort_order, g.name), '[]')
      from public.genres g where exists (select 1 from available a where a.genre_id = g.id)),
    'languages', (
      select coalesce(jsonb_agg(language order by songs desc, language), '[]')
      from (select language, count(*) as songs from available group by language) l)))
$$;

-------------------------------------------------------------- songs from a link

create function private.youtube_song(p_video text)
returns jsonb language sql stable set search_path = ''
as $$
  select private.song_json(a) from private.available_songs a
  join public.media_sources m on m.id = a.source_id
  where m.provider = 'youtube' and m.external_ref = p_video
$$;

-- The song for a video, or null when YouTube must first be asked about it.
create function public.find_youtube_song(p_user uuid, p_session uuid, p_video text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  s public.karaoke_sessions;
  refused text;
  blocked int;
  known public.songs;
begin
  select * into s from public.karaoke_sessions where id = p_session;
  refused := private.refusal(s, p_user, 'member');
  if refused is not null then return private.fail(refused); end if;
  if not coalesce((select value = 'true' from public.system_settings where key = 'youtube_enabled'), false) then
    return private.fail('YOUTUBE_OFF');
  end if;
  blocked := greatest(
    private.seconds_blocked('youtube:user:' || p_user, 20, '1 minute'),
    private.seconds_blocked('youtube:room:' || p_session, 60, '1 minute'));
  if blocked > 0 then return private.rate_limited(blocked); end if;
  perform private.count_hit('youtube:user:' || p_user, '1 minute');
  perform private.count_hit('youtube:room:' || p_session, '1 minute');

  select song.* into known from public.songs song
  join public.media_sources m on m.song_id = song.id
  where m.provider = 'youtube' and m.external_ref = p_video;
  -- The owner took this video away, so a link does not bring it back.
  if found and private.youtube_song(p_video) is null then return private.fail('VIDEO_UNAVAILABLE'); end if;
  -- YouTube's rules: ask again for a title that is 30 days old.
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('song',
    case when known.status = 'published' or known.updated_at > now() - interval '30 days'
      then private.youtube_song(p_video) end));
end $$;

-- Called by the server after YouTube has confirmed the video.
create function public.add_youtube_song(p_video text, p_title text, p_channel text)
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
    insert into public.songs (title, artist, language, status)
    values (left(p_title, 200), left(p_channel, 200), 'und', 'linked') returning id into song;
    insert into public.media_sources (song_id, provider, mode, external_ref, rights_record_id, status)
    values (song, 'youtube', 'embedded_lyrics_video', p_video, rights, 'ready');
  else
    update public.songs set title = left(p_title, 200), artist = left(p_channel, 200)
    where id = song and status = 'linked';
  end if;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('song', private.youtube_song(p_video)));
end $$;

grant execute on function public.find_youtube_song, public.add_youtube_song to service_role;
