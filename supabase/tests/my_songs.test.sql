begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

truncate public.songs cascade;
create temp table ids (ana uuid, ben uuid, one uuid, two uuid);
insert into ids values (gen_random_uuid(), gen_random_uuid(), null, null);
update ids set one = (public.add_youtube_song('aaaaaaaaaaa', 'One', 'x') #>> '{data,song,id}')::uuid,
  two = (public.add_youtube_song('bbbbbbbbbbb', 'Two', 'x') #>> '{data,song,id}')::uuid;
create function pg_temp.titles(p jsonb) returns text language sql as $$
  select coalesce(string_agg(s ->> 'title', ', ' order by n), '-')
  from jsonb_array_elements(p #> '{data,songs}') with ordinality x (s, n) $$;

select is((select pg_temp.titles(public.list_favorites(ana)) from ids), '-', 'nobody starts with favourites');
select is((select public.set_favorite(ana, one, true) ->> 'ok' from ids), 'true', 'a song can be saved');
select is((select public.set_favorite(ana, one, true) ->> 'ok' from ids), 'true', 'twice is the same as once');
update public.favorites set created_at = now() - interval '1 day';
select is((select public.set_favorite(ana, two, true) ->> 'ok' from ids), 'true', 'and so can another');
select is((select pg_temp.titles(public.list_favorites(ana)) from ids), 'Two, One', 'the latest comes first');
select is((select pg_temp.titles(public.list_favorites(ben)) from ids), '-', 'favourites are personal');
select is((select public.set_favorite(ana, gen_random_uuid(), true) ->> 'code' from ids), 'SONG_UNAVAILABLE', 'only real songs can be saved');

alter table public.songs disable trigger keep_song_number;
update public.songs set updated_at = now() - interval '40 days';
alter table public.songs enable trigger keep_song_number;
select public.set_favorite(ana, two, false) from ids;
select public.save_youtube_search('anything', '[]');
select is((select string_agg(title, ', ') from public.songs), 'One', 'saved songs are not forgotten, others are');
update public.songs set status = 'archived';
select is((select pg_temp.titles(public.list_favorites(ana)) from ids), '-', 'a song that was taken away is not offered');

insert into public.songs (title, artist, language) select 'S' || n, 'x', 'en' from generate_series(1, 199) n;
insert into public.favorites (user_id, song_id) select ana, s.id from ids, public.songs s on conflict do nothing;
select is((select public.set_favorite(ana, (public.add_youtube_song('ccccccccccc', 'More', 'x') #>> '{data,song,id}')::uuid, true) ->> 'code' from ids),
  'FAVORITES_FULL', 'there is an end to saving');

select is((select pg_temp.titles(public.list_recent_songs(ana)) from ids), '-', 'who has not sung has nothing recent');
select ok(not has_table_privilege('authenticated', 'public.favorites', 'select'), 'browsers cannot read favourites');
select ok(not has_function_privilege('authenticated', 'public.set_favorite(uuid, uuid, boolean)', 'execute')
  and not has_function_privilege('anon', 'public.list_recent_songs(uuid)', 'execute'), 'or call these directly');

select * from finish();
rollback;
