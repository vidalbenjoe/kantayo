begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

-- Start from an empty songbook, whatever the database holds.
truncate public.songs cascade;
delete from public.rights_records;

create temp table rights as
with added as (
  insert into public.rights_records (licensor, basis, reference, valid_from, valid_until)
  values ('current', 'owned', 'x', current_date - 9, null),
         ('last day', 'licensed', 'x', current_date - 9, (now() at time zone 'Asia/Manila')::date),
         ('expired', 'licensed', 'x', current_date - 9, (now() at time zone 'Asia/Manila')::date - 1),
         ('future', 'licensed', 'x', current_date + 2, null)
  returning id, licensor
) select * from added;

create function pg_temp.add_song(
  p_title text, p_artist text default 'Somebody', p_rights text default 'current',
  p_status text default 'published', p_source text default 'ready', p_language text default 'fil'
) returns int language sql as $$
  with song as (
    insert into public.songs (title, artist, language, status)
    values (p_title, p_artist, p_language, p_status) returning id, song_number
  ), source as (
    insert into public.media_sources (song_id, mode, duration_ms, rights_record_id, status)
    select song.id, 'embedded_lyrics_video', 200000, rights.id, p_source from song, rights where licensor = p_rights
    returning id
  ), asset as (
    insert into public.media_assets (media_source_id, kind, path, mime_type, bytes)
    select id, 'video', 'x.mp4', 'video/mp4', 1 from source
  ) select song_number from song $$;

create function pg_temp.find(p_query text, p_genre text default null, p_language text default null)
returns text[] language sql as $$
  select array(select jsonb_path_query(
    public.search_songs(gen_random_uuid()::text, p_query, p_genre, p_language, null, 50),
    '$.data.songs[*].title') #>> '{}') $$;

-- Finding songs
create temp table numbers as select pg_temp.add_song('Niño ng Dagat', 'Marikit') as nino;
select pg_temp.add_song('Dagat', 'Tala');
select pg_temp.add_song('Dagat at Langit', 'Tala');
select pg_temp.add_song('Asul na Langit', 'Dagat Boys');
select pg_temp.add_song('Don''t Stop, Bes!', 'Mga O''Neil');
select pg_temp.add_song('Taong ' || (select nino from numbers), 'Tala');
select pg_temp.add_song('Harana sa Bintana', 'Tala');

select is(pg_temp.find('nino'), array['Niño ng Dagat'], 'accents do not matter');
select is(pg_temp.find('NIÑO'), array['Niño ng Dagat'], 'nor does case');
select is(pg_temp.find('dagat'), array['Dagat', 'Dagat at Langit', 'Asul na Langit', 'Niño ng Dagat'],
  'the exact title comes first, then titles that start with it, then the rest');
select is(pg_temp.find('langit tala'), array['Dagat at Langit'], 'title and artist words, in any order');
select is(pg_temp.find('dont stop bes'), array['Don''t Stop, Bes!'], 'punctuation does not matter');
select is(pg_temp.find('oneil'), array['Don''t Stop, Bes!'], 'in artists either');
select is(pg_temp.find('hara'), array['Harana sa Bintana'], 'the start of a word is enough');
select is(pg_temp.find('hsrana'), array['Harana sa Bintana'], 'a typo still finds it');
select is(pg_temp.find((select nino::text from numbers)),
  array['Niño ng Dagat', 'Taong ' || (select nino from numbers)],
  'a song number comes before a title with the same digits');
select is(pg_temp.find('%'), '{}', 'symbols alone find nothing, not everything');
select is(pg_temp.find('_____'), '{}', 'wildcards have no power');
select is(cardinality(pg_temp.find('  ')), 7, 'spaces alone are no search');
select is(cardinality(pg_temp.find(null)), 7, 'without a search, all songs are listed');

-- What may be shown
select pg_temp.add_song('Hidden draft', p_status => 'draft');
select pg_temp.add_song('Hidden archived', p_status => 'archived');
select pg_temp.add_song('Hidden expired', p_rights => 'expired');
select pg_temp.add_song('Hidden future', p_rights => 'future');
select pg_temp.add_song('Hidden broken', p_source => 'broken');
insert into public.songs (title, artist, language, status) values ('Hidden unplayable', 'x', 'fil', 'published');
select is(pg_temp.find('hidden'), '{}', 'songs that may not or cannot be played never appear');
select ok(not pg_temp.find(null)::text like '%Hidden%', 'not even when browsing');
select pg_temp.add_song('Visible today', p_rights => 'last day');
select is(pg_temp.find('visible'), array['Visible today'], 'rights hold until the end of their last day');
select throws_ok(
  $$ insert into public.media_sources (song_id, mode, duration_ms) select id, 'native', 200000 from public.songs limit 1 $$,
  '23502', null, 'a source cannot exist without a rights record');

-- Song numbers
select throws_ok('update public.songs set song_number = song_number + 5000', null, 'A song number can never change',
  'a song number can never change');
create temp table gone as select pg_temp.add_song('Short life') as number;
delete from public.songs where title = 'Short life';
select ok(pg_temp.add_song('Next') > (select number from gone), 'or be used again');

-- Filters
insert into public.genres (slug, name) values ('test-a', 'A'), ('test-b', 'B');
update public.songs set genre_id = (select id from public.genres where slug = 'test-a') where title in ('Dagat', 'Hidden draft');
update public.songs set genre_id = (select id from public.genres where slug = 'test-b') where title = 'Hidden expired';
select pg_temp.add_song('Dagat sa Ingles', p_language => 'en');
select is(pg_temp.find('dagat', 'test-a'), array['Dagat'], 'search within a genre');
select is(pg_temp.find('dagat', null, 'en'), array['Dagat sa Ingles'], 'search within a language');
select is(public.get_catalog_filters() #> '{data}',
  '{"genres": [{"name": "A", "slug": "test-a"}], "languages": ["fil", "en"]}'::jsonb,
  'filters offer only what has songs to show');

-- A large songbook
delete from public.songs;
create temp table words as select array['araw','gabi','ulan','dagat','bituin','puso','awit','sayaw','bahay','kalsada',
  'langit','hangin','alaala','pangako','umaga','ngiti','luha','tinig','buwan','pag-ibig','river','summer','dream',
  'window','letter','silver','morning','highway','garden','thunder'] as w;
insert into public.songs (title, artist, language, status)
select initcap(w[1 + (n * 7) % 30] || ' ' || w[1 + (n / 30) % 30] || ' ' || w[1 + (n * 13 / 17) % 30]) || case when n % 5 = 0 then ' ' || n else '' end,
  initcap(w[1 + (n * 11) % 30] || ' band ' || n % 400), case when n % 3 = 0 then 'en' else 'fil' end, 'published'
from generate_series(1, 10000) n, words;
insert into public.media_sources (song_id, mode, duration_ms, rights_record_id, status)
select s.id, 'embedded_lyrics_video', 200000, r.id, 'ready' from public.songs s, rights r where r.licensor = 'current';
insert into public.media_assets (media_source_id, kind, path, mime_type, bytes)
select id, 'video', 'x.mp4', 'video/mp4', 1 from public.media_sources on conflict do nothing;
analyze public.songs; analyze public.media_sources; analyze public.media_assets;

create temp table paged (place int generated always as identity, number int);
do $$
declare answer jsonb; after jsonb;
begin
  for page in 1..500 loop
    answer := public.search_songs(gen_random_uuid()::text, 'dag', null, null, after, 30) -> 'data';
    insert into paged (number) select (s ->> 'number')::int from jsonb_array_elements(answer -> 'songs') s;
    after := nullif(answer -> 'next', 'null');
    exit when after is null;
  end loop;
end $$;
select is((select count(*)::int from paged),
  (select count(*)::int from public.songs where ' ' || search_text like '% dag%'), 'pages leave nothing out');
select is((select count(distinct number)::int from paged), (select count(*)::int from paged), 'and repeat nothing');

-- One wrong letter in the middle of a title still leads to that title
create temp table typos as
select title, overlay(title placing 'x' from (3 + n % (char_length(title) - 4))::int for 1) as typed
from (select title, row_number() over (order by id) as n from public.songs order by id limit 200) t;
select cmp_ok((select count(*)::int from typos where title = any (pg_temp.find(typed))), '>=', 190,
  'at least 95% of titles are found despite a wrong letter');

create temp table speed (q text, ms numeric);
do $$
declare started timestamptz; q text;
begin
  for round in 1..5 loop
    foreach q in array array['', 'd', 'da', 'dag', 'dagat', 'dagat gabi', 'gabi dagat', 'dsgat gabi', 'puso', 'band 12',
      '10', '10500', 'summer window', 'sumer windoe', 'pag-ibig', 'zzzzzz', 'morning highway garden', 'awit', 'thunder band', 'a'] loop
      started := clock_timestamp();
      perform public.search_songs(gen_random_uuid()::text, q, null, null, null, 30);
      insert into speed (q, ms) values (q, extract(epoch from clock_timestamp() - started) * 1000);
    end loop;
  end loop;
end $$;
select diag('10,000 songs: median ' || round(percentile_cont(0.5) within group (order by ms)::numeric, 1)
  || ' ms, 95% within ' || round(percentile_cont(0.95) within group (order by ms)::numeric, 1) || ' ms') from speed;
select cmp_ok((select percentile_cont(0.95) within group (order by ms) from speed)::numeric, '<', 100::numeric,
  '95% of searches take under 100 ms');

-- Limits and access
do $$ begin
  for n in 1..600 loop perform public.search_songs('busy', '!', null, null, null, 1); end loop;
end $$;
select is(public.search_songs('busy', 'x', null, null, null, 1) ->> 'code', 'RATE_LIMITED',
  'one address cannot search without end');
select ok(not has_table_privilege('authenticated', 'public.songs', 'select')
  and not has_table_privilege('anon', 'private.available_songs', 'select'), 'browsers cannot read the songbook directly');
select ok(not has_function_privilege('authenticated', 'public.search_songs(text,text,text,text,jsonb,int)', 'execute'),
  'or search past the server''s limits');

select * from finish();
rollback;
