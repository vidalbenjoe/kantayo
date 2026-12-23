begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

delete from public.playbacks; delete from public.songs;
create temp table made as with r as (
  insert into public.rights_records (licensor, basis, reference, valid_from) values ('test', 'platform_embed', 'x', '2020-01-01') returning id
), s as (
  insert into public.songs (title, artist, language, status) values ('Song', 'x', 'fil', 'published') returning id
) select r.id as rights, s.id as song from r, s;
create function pg_temp.available() returns text language sql as $$
  select m.provider from private.available_songs a join public.media_sources m on m.id = a.source_id $$;

select is((select value from public.system_settings where key = 'youtube_enabled'), 'false', 'YouTube is off');
insert into public.media_sources (song_id, provider, mode, external_ref, duration_ms, rights_record_id, status)
select song, 'youtube', 'embedded_lyrics_video', 'abcdefghijk', 200000, rights, 'ready' from made;
select is(pg_temp.available(), null, 'so a song that has only a YouTube video does not exist for users');
update public.system_settings set value = 'true' where key = 'youtube_enabled';
select is(pg_temp.available(), 'youtube', 'and does when YouTube is on');
update public.system_settings set value = '"yes"' where key = 'youtube_enabled';
select is(pg_temp.available(), null, 'anything but true means off');
delete from public.system_settings where key = 'youtube_enabled';
select is(pg_temp.available(), null, 'and so does a missing setting');

select throws_ok($$ insert into public.media_sources (song_id, provider, mode, external_ref, duration_ms, rights_record_id)
  select song, 'youtube', 'embedded_lyrics_video', '"><script>', 200000, rights from made $$, '23514', null, 'a YouTube id must look like one');
select throws_ok($$ insert into public.media_sources (song_id, provider, mode, external_ref, duration_ms, rights_record_id)
  select song, 'youtube', 'native', 'abcdefghijk', 200000, rights from made $$, '23514', null,
  'YouTube can never be used for our own lyrics');

insert into public.media_sources (song_id, provider, mode, duration_ms, rights_record_id, status)
select song, 'storage', 'embedded_lyrics_video', 200000, rights, 'ready' from made;
select is(pg_temp.available(), null, 'a source without its file cannot be played');
insert into public.media_assets (media_source_id, kind, path, mime_type, bytes)
select id, 'video', 'x.mp4', 'video/mp4', 1 from public.media_sources where provider = 'storage';
select is(pg_temp.available(), 'storage', 'with its file it can');
update public.media_sources set mode = 'native' where provider = 'storage';
select is(pg_temp.available(), null, 'native songs wait for the lyrics engine');

select is((select public from storage.buckets where id = 'media'), false, 'the media bucket is private');
select ok(not has_table_privilege('authenticated', 'public.media_assets', 'select')
  and not has_table_privilege('authenticated', 'public.system_settings', 'select'), 'browsers cannot read media or settings');

select * from finish();
rollback;
