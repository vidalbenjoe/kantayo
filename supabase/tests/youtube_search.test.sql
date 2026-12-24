begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

truncate public.songs cascade; delete from public.youtube_searches;
delete from public.rate_limits where bucket like 'youtube-search:%';
create temp table ids (tv uuid, ana uuid, room uuid);
insert into ids values (gen_random_uuid(), gen_random_uuid(), null);
update ids set room = (public.cmd_create_session(tv, gen_random_uuid(), 'Room', 'ip') #>> '{data,sessionId}')::uuid;
create function pg_temp.look(p_text text, p_room uuid default null) returns jsonb language sql as $$
  -- The limit per person is not what these tests are about.
  delete from public.rate_limits where bucket like 'youtube-search:user:%';
  select public.begin_youtube_search(tv, coalesce(p_room, room), p_text) from ids $$;
create function pg_temp.titles(p jsonb) returns text language sql as $$
  select string_agg(s ->> 'title', ', ' order by n) from jsonb_array_elements(p #> '{data,songs}') with ordinality x (s, n) $$;

select is((select public.begin_youtube_search(ana, room, 'x') ->> 'code' from ids), 'NOT_A_MEMBER', 'strangers cannot search');
select is(pg_temp.look(' !! ') ->> 'code', 'INVALID_INPUT', 'there must be something to look for');
select is(pg_temp.look('Ulan karaoke') #> '{data,songs}', 'null'::jsonb, 'a new search goes to Google');
select is(pg_temp.titles(public.save_youtube_search('Ulan karaoke',
  '[{"videoId":"bbbbbbbbbbb","title":"B","channel":"x"},{"videoId":"aaaaaaaaaaa","title":"A","channel":"x"}]')),
  'B, A', 'results keep the order of YouTube');
select is(pg_temp.titles(pg_temp.look('  ULÁN   karaoke! ')), 'B, A', 'the same words again are answered from the saved results');
select is((select count from public.rate_limits where bucket like 'youtube-search:day:%'), 1, 'and do not count against the day');
select is(jsonb_array_length(public.search_songs('ip', '', null, null, null, 30) #> '{data,songs}'), 0, 'results are not in the songbook');
select ok((select min(song_number) > 100000000 from public.songs), 'and use none of its numbers');

update public.songs set status = 'archived' where title = 'B';
select is(pg_temp.titles(pg_temp.look('ulan karaoke')), 'A', 'a video that was taken away is left out');
update public.songs set status = 'published' where title = 'A';
select ok((select song_number < 100000000 from public.songs where title = 'A'), 'a video that enters the songbook gets a short number');
select throws_ok($$ update public.songs set song_number = 5 where title = 'A' $$, 'P0001', null, 'which then never changes');

update public.youtube_searches set searched_at = now() - interval '8 days';
select is(pg_temp.look('ulan karaoke') #> '{data,songs}', 'null'::jsonb, 'after a week Google is asked again');
select is(pg_temp.titles(public.save_youtube_search('nothing here', '[]')), null, 'finding nothing is also an answer');

-- Limits
do $$ begin for n in 1..60 loop perform pg_temp.look('one room ' || n); end loop; end $$;
select is(pg_temp.look('one more') ->> 'code', 'YOUTUBE_SEARCH_LIMIT', 'one room cannot use up the day');
select is((select count from public.rate_limits where bucket like 'youtube-search:day:%'), 40, 'because it stops at 40');
select is(pg_temp.look('nothing here') #> '{data,songs}', '[]'::jsonb, 'saved results still work');
create temp table other as select (public.cmd_create_session(tv, gen_random_uuid(), 'Two', 'ip') #>> '{data,sessionId}')::uuid as room from ids;
select public.end_youtube_search_day();
select is((select pg_temp.look('other room', room) ->> 'code' from other), 'YOUTUBE_SEARCH_LIMIT', 'the day ends for everyone when Google says so');

alter table public.songs disable trigger keep_song_number;
insert into public.songs (song_number, title, artist, language, status, updated_at)
values (100900000, 'Old', 'x', 'und', 'linked', now() - interval '31 days');
alter table public.songs enable trigger keep_song_number;
select public.save_youtube_search('later', '[]');
select is((select count(*)::int from public.songs where title = 'Old'), 0, 'unused results are forgotten after a month');
select ok(not has_table_privilege('authenticated', 'public.youtube_searches', 'select')
  and not has_function_privilege('authenticated', 'public.save_youtube_search(text, jsonb)', 'execute'), 'browsers cannot reach any of this');

select * from finish();
rollback;
