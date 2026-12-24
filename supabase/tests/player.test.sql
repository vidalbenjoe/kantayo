begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

truncate public.songs cascade;
create temp table made as with r as (
  insert into public.rights_records (licensor, basis, reference, valid_from) values ('test', 'platform_embed', 'x', '2020-01-01') returning id
), s as (
  insert into public.songs (title, artist, language, status) values ('Song', 'x', 'fil', 'published') returning id
) select r.id as rights, s.id as song from r, s;
create function pg_temp.available() returns text language sql as $$
  select m.provider from private.available_songs a join public.media_sources m on m.id = a.source_id $$;

update public.system_settings set value = 'false' where key = 'youtube_enabled';
select is((select value from public.system_settings where key = 'youtube_enabled'), 'false', 'while YouTube is off');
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
select is(pg_temp.available(), null, 'a native song does not play a video');
update public.media_assets set kind = 'instrumental', mime_type = 'audio/mpeg' where path = 'x.mp4';
select is(pg_temp.available(), null, 'and needs lyrics as well as music');
insert into public.lyrics_tracks (media_source_id, version, granularity, document, source_format, source_text)
select id, 1, 'line', '{"granularity": "line", "lines": []}', 'lrc', '' from public.media_sources where provider = 'storage';
select is(pg_temp.available(), null, 'which must be the active version');
update public.lyrics_tracks set is_active = true;
select is(pg_temp.available(), 'storage', 'with both it can be sung');
select throws_ok($$ insert into public.lyrics_tracks (media_source_id, version, granularity, document, source_format, source_text, is_active)
  select media_source_id, 2, granularity, document, source_format, '', true from public.lyrics_tracks $$, '23505', null, 'only one version is active');
select throws_ok($$ update public.lyrics_tracks set granularity = 'word' $$, '23514', null, 'the granularity is that of the document');
select throws_ok($$ update public.media_assets set mime_type = 'video/mp4' $$, '23514', null, 'a file must suit its purpose');

select is((select public from storage.buckets where id = 'media'), false, 'the media bucket is private');
select ok(not has_table_privilege('authenticated', 'public.media_assets', 'select')
  and not has_table_privilege('authenticated', 'public.lyrics_tracks', 'select')
  and not has_table_privilege('authenticated', 'public.system_settings', 'select'), 'browsers cannot read media, lyrics or settings');

select * from finish();
rollback;
