-- The songbook. Design: docs/database-design.md. Browsers have no access; the
-- server reads it through search_songs and get_catalog_filters.

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

-- What search compares: lower case, no accents or punctuation, single spaces.
-- "Niño's Awit!" becomes "ninos awit". Marked immutable so that columns can be
-- generated from it, which holds as long as the accent rules never change.
create function private.search_key(p_text text)
returns text language sql immutable parallel safe set search_path = ''
as $$
  select trim(regexp_replace(
    regexp_replace(
      lower(extensions.unaccent('extensions.unaccent'::regdictionary, p_text)),
      '[''’`]', '', 'g'),
    '[^[:alnum:]]+', ' ', 'g'))
$$;

create table public.genres (
  id smallint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]{1,40}$'),
  name text not null check (char_length(name) between 1 and 40),
  sort_order smallint not null default 0
);

-- Printed songbooks and singers' memories rely on these numbers, so they are
-- never reused or changed.
create sequence public.song_numbers as int start 10001;

create table public.songs (
  id uuid primary key default gen_random_uuid(),
  song_number int not null unique default nextval('public.song_numbers'),
  title text not null check (char_length(title) between 1 and 200),
  artist text not null check (char_length(artist) between 1 and 200),
  -- ISO 639 codes, such as fil, ceb and en
  language text not null check (language ~ '^[a-z]{2,3}$'),
  genre_id smallint references public.genres,
  release_year smallint check (release_year between 1500 and 2200),
  is_explicit boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  title_key text collate "C" generated always as (private.search_key(title)) stored,
  search_text text generated always as (private.search_key(title || ' ' || artist)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter sequence public.song_numbers owned by public.songs.song_number;
create index songs_search on public.songs using gin (search_text extensions.gin_trgm_ops);
create index songs_browse on public.songs (title_key, song_number) where status = 'published';

create function private.keep_song_number()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.song_number <> old.song_number then
    raise exception 'A song number can never change';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger keep_song_number before update on public.songs
  for each row execute function private.keep_song_number();

create table public.rights_records (
  id uuid primary key default gen_random_uuid(),
  licensor text not null check (char_length(licensor) between 1 and 200),
  basis text not null check (basis in ('owned', 'commissioned', 'licensed', 'public_domain')),
  reference text not null check (char_length(reference) between 1 and 500),
  -- Recorded, not enforced by location in the MVP. See ADR-0011.
  territories text[] not null default '{}',
  covers text[] not null default '{}',
  valid_from date not null,
  valid_until date check (valid_until >= valid_from),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table public.media_sources (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs on delete cascade,
  provider text not null default 'storage' check (provider in ('storage')),
  mode text not null check (mode in ('embedded_lyrics_video', 'native')),
  external_ref text,
  duration_ms int not null check (duration_ms between 1000 and 3600000),
  -- No default and no exceptions: ADR-0011.
  rights_record_id uuid not null references public.rights_records,
  priority smallint not null default 0,
  status text not null default 'draft' check (status in ('draft', 'ready', 'disabled', 'broken')),
  created_at timestamptz not null default now()
);
create index media_sources_song on public.media_sources (song_id, priority);
create index media_sources_rights on public.media_sources (rights_record_id);

alter table public.genres enable row level security;
alter table public.songs enable row level security;
alter table public.rights_records enable row level security;
alter table public.media_sources enable row level security;

--------------------------------------------------------------- what may be shown

-- Rights end with the day in the Philippines, not at midnight UTC.
create function private.rights_are_current(r public.rights_records)
returns boolean language sql stable set search_path = ''
as $$
  select (now() at time zone 'Asia/Manila')::date
    between r.valid_from and coalesce(r.valid_until, 'infinity'::date)
$$;

-- The only definition of a song that people may see, and later reserve: it is
-- published and has a playable source with current rights.
create view private.available_songs as
select s.*, source.id as source_id, source.duration_ms
from public.songs s
cross join lateral (
  select m.id, m.duration_ms
  from public.media_sources m
  join public.rights_records r on r.id = m.rights_record_id
  where m.song_id = s.id and m.status = 'ready' and private.rights_are_current(r)
  order by m.priority, m.id
  limit 1
) source
where s.status = 'published';

-------------------------------------------------------------------------- search

create function private.song_json(a private.available_songs)
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'id', a.id, 'number', a.song_number, 'title', a.title, 'artist', a.artist,
    'language', a.language, 'year', a.release_year, 'explicit', a.is_explicit,
    'durationMs', a.duration_ms,
    'genre', (select name from public.genres where id = a.genre_id))
$$;

/*
  Without a query, lists songs by title. With one, ranks them:
    1000  the exact song number
     900  the exact title
     800  a title that starts with the query
     700  a song number that starts with the query
     600  every word of the query begins a word in the title or artist
    <600  similar spelling, for typos
  Similar spellings appear only when nothing contains the words themselves.

  p_after is the "next" value of the previous page.
*/
create function public.search_songs(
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
      where (a.title_key, a.song_number) > (after_title collate "C", after_number)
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

create function public.get_catalog_filters()
returns jsonb language sql stable security definer set search_path = ''
as $$
  with available as (select genre_id, language from private.available_songs)
  select jsonb_build_object('ok', true, 'data', jsonb_build_object(
    'genres', (
      select coalesce(jsonb_agg(jsonb_build_object('slug', g.slug, 'name', g.name)
        order by g.sort_order, g.name), '[]')
      from public.genres g where exists (select 1 from available a where a.genre_id = g.id)),
    'languages', (
      select coalesce(jsonb_agg(language order by songs desc, language), '[]')
      from (select language, count(*) as songs from available group by language) l)))
$$;

grant execute on function public.search_songs, public.get_catalog_filters to service_role;
