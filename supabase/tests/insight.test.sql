begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

create temp table ids (boss uuid, editor uuid, guest uuid, tv uuid, room uuid, old_room uuid, song uuid, other uuid);
insert into ids values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid());
insert into auth.users (id, email) select boss, 'b' from ids union all select editor, 'e' from ids;
insert into public.app_admins (user_id, role) select boss, 'admin' from ids union all select editor, 'editor' from ids;
create function pg_temp.code(p jsonb) returns text language sql as $$ select coalesce(p ->> 'code', 'OK') $$;

select is(pg_temp.code(answer), 'ADMIN_ONLY', name || ' is for admins only') from ids, lateral (values
  ('admin_get_settings', public.admin_get_settings(guest)),
  ('admin_save_settings', public.admin_save_settings(guest, '{}')),
  ('admin_report', public.admin_report(guest, '2026-01-01', '2026-01-02')),
  ('admin_usage', public.admin_usage(guest, '2026-01-01', '2026-01-02')),
  ('admin_history', public.admin_history(guest, '2026-01-01', '2026-01-02', null, 10)),
  ('admin_list_rooms', public.admin_list_rooms(guest)),
  ('admin_end_room', public.admin_end_room(guest, null)),
  ('admin_take_stale_uploads', public.admin_take_stale_uploads(guest))) as calls (name, answer);

-- Settings
select is((select pg_temp.code(public.admin_save_settings(editor, '{"songsPerGuest": 5}')) from ids), 'FULL_ADMIN_ONLY', 'an editor cannot change settings');
select is((select pg_temp.code(public.admin_save_settings(boss, '{"last_clean_up": 1}')) from ids), 'INVALID_INPUT', 'only known settings can be changed');
select is((select public.admin_save_settings(boss, '{"songsPerGuest": 5, "allowDuplicateSongs": true}') #>> '{data,songsPerGuest}' from ids), '5', 'an admin can');
update ids set room = (public.cmd_create_session(tv, gen_random_uuid(), 'Santos Family', 'ip1') #>> '{data,sessionId}')::uuid;
select is((select (max_active_per_guest, allow_duplicate_songs)::text from public.karaoke_sessions, ids where id = room), '(5,t)', 'new rooms start with these rules');
select public.admin_save_settings(boss, '{"newRoomsAllowed": false}') from ids;
select is((select pg_temp.code(public.cmd_create_session(tv, gen_random_uuid(), 'x', 'ip1')) from ids), 'ROOMS_PAUSED', 'new rooms can be paused');
select public.admin_save_settings(boss, '{"newRoomsAllowed": true}') from ids;
select ok((select detail -> 'before' = '{"newRoomsAllowed": false}' from public.audit_log where action = 'settings.update' order by id desc limit 1), 'the log keeps the old value');

-- Reports on days long ago, where no other data can be
update ids set song = (public.add_youtube_song('zzzzzzzzz_1', 'Report One', 'x') #>> '{data,song,id}')::uuid,
  other = (public.add_youtube_song('zzzzzzzzz_2', 'Report Two', 'x') #>> '{data,song,id}')::uuid;
insert into public.playbacks (session_id, song_id, media_source_id, singer_name, status, started_at, ended_at, played_ms)
select null, case when v.one then song else other end, (select id from public.media_sources where song_id = case when v.one then song else other end),
  'Tita Baby', v.status, v.at::timestamptz, v.at::timestamptz + interval '3 minutes', v.ms
from ids, (values
  -- The first moment and the last one of 5 May in Manila
  (true, 'completed', '2020-05-05 00:00:00+08', 180000), (true, 'completed', '2020-05-05 23:59:59.999+08', 170000),
  -- Just outside
  (true, 'completed', '2020-05-04 23:59:59.999+08', 1), (true, 'completed', '2020-05-06 00:00:00+08', 1),
  (true, 'skipped', '2020-05-05 12:00:00+08', 10000), (false, 'failed', '2020-05-05 13:00:00+08', null),
  (false, 'failed', '2020-05-05 14:00:00+08', 0), (false, 'ended', '2020-05-05 15:00:00+08', null)) as v (one, status, at, ms);
create temp table report as select public.admin_report(editor, '2020-05-05', '2020-05-05') -> 'data' as d from ids;
select is((select d -> 'totals' from report), '{"started": 6, "completed": 2, "failed": 2, "playedMs": 360000}'::jsonb, 'totals count exactly the songs of that day in Manila');
select is((select d #>> '{days,0,started}' from report), '6', 'and so does the day');
select is((select sum((s ->> 'started')::int)::int from report, jsonb_array_elements(d -> 'songs') s), 6, 'and so do the songs together');
select is((select d #>> '{songs,0,title}' from report), 'Report One', 'failed attempts do not make a song popular');
select is((select sum((u ->> 'started')::int)::int from ids, jsonb_array_elements(public.admin_usage(editor, '2020-05-05', '2020-05-05') #> '{data,rows}') u), 6, 'the export for licensors agrees');
select is((select u ->> 'licensor' from ids, jsonb_array_elements(public.admin_usage(editor, '2020-05-05', '2020-05-05') #> '{data,rows}') u limit 1), 'YouTube', 'and names who allowed it');
create temp table history as select public.admin_history(editor, '2020-05-05', '2020-05-05', null, 4) -> 'data' as d from ids;
select is((select jsonb_array_length(d -> 'songs') + jsonb_array_length(public.admin_history(editor, '2020-05-05', '2020-05-05', d -> 'next', 4) #> '{data,songs}') from ids, history), 6, 'the history shows each song once');
select ok((select d::text not like '%Tita%' from history), 'without who sang it');

-- Rooms
create temp table rooms as select r from ids, jsonb_array_elements(public.admin_list_rooms(editor) #> '{data,rooms}') r where r ->> 'id' = room::text;
select ok((select r ->> 'people' = '0' and r ->> 'waiting' = '0' from rooms), 'open rooms are listed');
select ok((select r::text not like '%Santos%' and r::text not like '%' || (select pin from public.session_pairings, ids where session_id = room) || '%' from rooms), 'without their name or PIN');
select is((select pg_temp.code(public.admin_end_room(editor, room)) from ids), 'FULL_ADMIN_ONLY', 'an editor cannot end one');
select is((select pg_temp.code(public.admin_end_room(boss, room)) from ids), 'OK', 'an admin can');
select is((select status from public.karaoke_sessions, ids where id = room), 'ended', 'and it ends');
select is((select payload_event from (select event as payload_event from realtime.messages m, ids where m.topic like '%' || room || '%' order by m.inserted_at desc, (m.payload ->> 'revision')::int desc limit 1) x), 'session.ended', 'which its devices are told');

-- Retention, on both sides of every limit
insert into auth.users (id, is_anonymous, created_at, last_sign_in_at) values
  ('00000000-0000-4000-8000-00000000aa59', true, now() - interval '99 days', now() - interval '59 days'),
  ('00000000-0000-4000-8000-00000000aa61', true, now() - interval '99 days', now() - interval '61 days'),
  ('00000000-0000-4000-8000-00000000aa62', false, now() - interval '99 days', now() - interval '99 days');
insert into public.favorites (user_id, song_id) select '00000000-0000-4000-8000-00000000aa61', song from ids;
insert into public.karaoke_sessions (id, name, created_by, status, ended_at) values
  ('00000000-0000-4000-8000-00000000bb29', 'Recent', gen_random_uuid(), 'ended', now() - interval '29 days'),
  ('00000000-0000-4000-8000-00000000bb31', 'Family', gen_random_uuid(), 'ended', now() - interval '31 days');
insert into public.session_members (session_id, user_id, role, display_name)
select s, gen_random_uuid(), 'guest', 'Ana' from unnest(array['00000000-0000-4000-8000-00000000bb29', '00000000-0000-4000-8000-00000000bb31']::uuid[]) s;
insert into public.queue_items (session_id, song_id, member_id, status)
select m.session_id, song, m.id, 'done' from public.session_members m, ids where m.session_id::text like '00000000-0000-4000-8000-00000000bb%';
insert into public.playbacks (session_id, queue_item_id, song_id, singer_name, status, started_at, ended_at)
select i.session_id, i.id, i.song_id, 'Ana', 'completed', s.ended_at, s.ended_at from public.queue_items i join public.karaoke_sessions s on s.id = i.session_id
where s.id::text like '00000000-0000-4000-8000-00000000bb%';
alter table public.songs disable trigger keep_song_number;
insert into public.songs (song_number, title, artist, language, status, updated_at) values
  (900000001, 'Unused', 'x', 'und', 'linked', now() - interval '31 days'), (900000002, 'Newer', 'x', 'und', 'linked', now() - interval '29 days');
update public.songs set updated_at = now() - interval '99 days' where id in (select song from ids);
alter table public.songs enable trigger keep_song_number;
create temp table before as select count(*) as playbacks from public.playbacks;
select lives_ok('select private.run_daily_clean_up()', 'the daily clean-up runs');

select is((select string_agg(right(id::text, 2), ' ' order by id) from auth.users where id::text like '00000000-0000-4000-8000-00000000aa%'), '59 62', 'only browsers unused for 60 days go, never real accounts');
select is((select count(*)::int from public.favorites where user_id::text like '%aa61'), 0, 'with their favourites');
select is((select string_agg(right(session_id::text, 2), ' ') from public.session_members where session_id::text like '00000000-0000-4000-8000-00000000bb%'), '29', 'people leave the records 30 days after their room ended');
select is((select string_agg(name, ' ' order by id) from public.karaoke_sessions where id::text like '00000000-0000-4000-8000-00000000bb%'), 'Recent Past room', 'and the room loses its name');
select is((select string_agg(singer_name || '.', ' ' order by session_id) from public.playbacks where session_id::text like '00000000-0000-4000-8000-00000000bb%'), 'Ana. .', 'singers lose theirs in the history');
select is((select count(*) from public.playbacks), (select playbacks from before), 'but nothing disappears from the reports');
select is((select string_agg(title, ' ' order by title) from public.songs where song_number > 900000000 or id in (select song from ids)), 'Newer Report One', 'songs from YouTube go when nobody uses or sang them');
select ok((select value ? 'at' from public.system_settings where key = 'last_clean_up'), 'and the clean-up says that it ran');
select ok(not has_function_privilege('authenticated', 'public.admin_end_room(uuid, uuid)', 'execute')
  and not has_function_privilege('service_role', 'private.run_daily_clean_up()', 'execute'), 'nobody else can start any of this');

select * from finish();
rollback;
