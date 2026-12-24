begin;
create extension if not exists pgtap with schema extensions;
select plan(40);

truncate public.songs cascade;
create temp table ids (boss uuid, guest uuid, song uuid, source uuid, rights uuid, old_rights uuid, upload uuid);
insert into ids (boss, guest) values (gen_random_uuid(), gen_random_uuid());
insert into auth.users (id) select boss from ids;
insert into public.app_admins (user_id, role) select boss, 'admin' from ids;
create function pg_temp.code(p jsonb) returns text language sql as $$ select coalesce(p ->> 'code', 'OK') $$;
create function pg_temp.save(p_song uuid, p_title text) returns jsonb language sql as $$
  select public.admin_save_song(boss, p_song, jsonb_build_object('title', p_title, 'artist', 'Koro', 'language', 'fil',
    'genre', 'folk', 'year', 1999, 'explicit', false)) from ids $$;
create function pg_temp.status(p_status text) returns text language sql as $$
  select pg_temp.code(public.admin_set_song_status(boss, song, p_status)) from ids $$;
create function pg_temp.seen(p_text text) returns int language sql as $$
  select jsonb_array_length(public.search_songs(gen_random_uuid()::text, p_text, null, null, null, 30) #> '{data,songs}') $$;

-- Everything is closed to everybody else
select is(pg_temp.code(answer), 'ADMIN_ONLY', name || ' is for admins only') from ids, lateral (values
  ('admin_me', public.admin_me(guest)),
  ('admin_list_songs', public.admin_list_songs(guest, null, null, null, 10)),
  ('admin_get_song', public.admin_get_song(guest, null)),
  ('admin_save_song', public.admin_save_song(guest, null, '{}')),
  ('admin_set_song_status', public.admin_set_song_status(guest, null, 'published')),
  ('admin_list_rights', public.admin_list_rights(guest)),
  ('admin_save_rights', public.admin_save_rights(guest, null, '{}')),
  ('admin_add_source', public.admin_add_source(guest, null, '{}')),
  ('admin_update_source', public.admin_update_source(guest, null, '{}')),
  ('admin_get_source', public.admin_get_source(guest, null)),
  ('admin_begin_upload', public.admin_begin_upload(guest, null, 'video', 'x', 'x')),
  ('admin_get_upload', public.admin_get_upload(guest, null)),
  ('admin_finish_upload', public.admin_finish_upload(guest, null, 1, 1)),
  ('admin_add_lyrics', public.admin_add_lyrics(guest, null, 'lrc', '', '{}')),
  ('admin_update_lyrics', public.admin_update_lyrics(guest, null, true, 0)),
  ('admin_start_import', public.admin_start_import(guest, '[]')),
  ('admin_commit_import', public.admin_commit_import(guest, null, false))) as calls (name, answer);

update ids set song = (pg_temp.save(null, 'Awit') #>> '{data,id}')::uuid;
select is((select status from public.songs), 'draft', 'a new song is a draft');
select is(pg_temp.status('published'), 'SONG_NOT_READY', 'without a source it cannot be published');
select throws_ok($$ update public.songs set status = 'published' $$, 'KA001', null, 'not even around the function');

update ids set rights = (public.admin_save_rights(boss, null, '{"licensor":"Us","basis":"owned","reference":"x","territories":[],"covers":["all"],"validFrom":"2020-01-01","validUntil":null,"notes":""}') #>> '{data,id}')::uuid,
  old_rights = (public.admin_save_rights(boss, null, '{"licensor":"Old","basis":"licensed","reference":"x","territories":["PH"],"covers":[],"validFrom":"2020-01-01","validUntil":"2021-01-01","notes":""}') #>> '{data,id}')::uuid;
update ids set source = (public.admin_add_source(boss, song, jsonb_build_object('mode', 'native', 'rightsId', old_rights)) #>> '{data,sources,0,id}')::uuid;
select is((select pg_temp.code(public.admin_begin_upload(boss, source, 'video', 'video/mp4', 'mp4')) from ids), 'INVALID_INPUT', 'a native song takes no video with lyrics');
update ids set upload = (public.admin_begin_upload(boss, source, 'instrumental', 'audio/mpeg', 'mp3') #>> '{data,uploadId}')::uuid;
select is((select pg_temp.code(public.admin_finish_upload(boss, upload, 1000, 60000)) from ids), 'OK', 'music can be added');
select is((select pg_temp.code(public.admin_finish_upload(boss, upload, 1000, 60000)) from ids), 'NOT_FOUND', 'an upload finishes once');
select is((select status from public.media_sources), 'draft', 'music alone is not enough');
select public.admin_add_lyrics(boss, source, 'lrc', 'x', '{"granularity":"line","lines":[]}') from ids;
select is((select status from public.media_sources), 'draft', 'nor are lyrics that nobody chose');
select public.admin_update_lyrics(boss, (select id from public.lyrics_tracks), true, 200) from ids;
select is((select status from public.media_sources), 'ready', 'with chosen lyrics the source is ready');
select is(pg_temp.status('published'), 'SONG_NOT_READY', 'but old rights still stop it');
select public.admin_update_source(boss, source, jsonb_build_object('rightsId', rights)) from ids;
select is(pg_temp.status('published'), 'OK', 'current rights open the gate');
select is(pg_temp.seen('awit'), 1, 'and guests can find it');
select public.admin_update_source(boss, source, '{"enabled": false}') from ids;
select is(pg_temp.seen('awit'), 0, 'a source that is switched off hides the song');
select public.admin_update_source(boss, source, '{"enabled": true}') from ids;
select is(pg_temp.seen('awit'), 1, 'and on again shows it');
select is(pg_temp.status('archived'), 'OK', 'a song can be archived');

-- Imports
create temp table job as select public.admin_start_import(boss, '[
  {"row":2,"title":"AWIT!","artist":"Koro","language":"fil","genre":null,"year":null,"explicit":false,"videoId":null},
  {"row":3,"title":"Bago","artist":"Koro","language":"fil","genre":"folk","year":2001,"explicit":true,"videoId":null},
  {"row":4,"title":"Video","artist":"Koro","language":"en","genre":null,"year":null,"explicit":false,"videoId":"aaaaaaaaaaa"}]') -> 'data' as d from ids;
select is((select d -> 'existing' from job), '[2]'::jsonb, 'an import recognises songs that are here');
select is((select count(*)::int from public.songs), 1, 'and changes nothing until it is confirmed');
select is((select public.admin_commit_import(boss, (d ->> 'importId')::uuid, true) -> 'data' from ids, job), '{"created": 2, "published": 1}'::jsonb, 'then it adds the new ones, and publishes what can be');
select is((select public.admin_commit_import(boss, (d ->> 'importId')::uuid, true) #>> '{data,created}' from ids, job), '0', 'once');
select is((select max(song_number) < 100000000 from public.songs), true, 'with short numbers');

select cmp_ok((select count(*)::int from public.audit_log a, ids where a.actor_id = boss), '>=', 14, 'every change is written down');
select throws_ok($$ delete from public.audit_log $$, 'P0001', null, 'and stays written');
select ok(not has_table_privilege('authenticated', 'public.app_admins', 'select')
  and not has_table_privilege('authenticated', 'public.audit_log', 'select')
  and not has_table_privilege('authenticated', 'public.media_uploads', 'insert')
  and not has_function_privilege('authenticated', 'public.admin_save_song(uuid, uuid, jsonb)', 'execute'), 'browsers reach none of it');

select * from finish();
rollback;
