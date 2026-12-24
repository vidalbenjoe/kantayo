begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

truncate public.songs cascade;
create temp table ids (tv uuid, ana uuid, stranger uuid, room uuid);
insert into ids values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), null);
update ids set room = (public.cmd_create_session(tv, gen_random_uuid(), 'Room', 'ip') #>> '{data,sessionId}')::uuid;
select public.cmd_join_session(ana, gen_random_uuid(), 'Ana', 'ip', p.pin)
from ids join public.session_pairings p on p.session_id = room;
create function pg_temp.find(p_video text, p_user uuid default null) returns jsonb language sql as $$
  select public.find_youtube_song(coalesce(p_user, ana), room, p_video) from ids $$;
create function pg_temp.search(p_text text) returns int language sql as $$
  select jsonb_array_length(public.search_songs(gen_random_uuid()::text, p_text, null, null, null, 30) #> '{data,songs}') $$;

select is((select value from public.system_settings where key = 'youtube_enabled'), 'true', 'YouTube is on during the free beta');
select is(pg_temp.find('aaaaaaaaaaa', (select stranger from ids)) ->> 'code', 'NOT_A_MEMBER', 'strangers cannot look up videos');
select is(pg_temp.find('aaaaaaaaaaa') #> '{data,song}', 'null'::jsonb, 'YouTube is asked about a new video');

create temp table added as select public.add_youtube_song('aaaaaaaaaaa', 'Awit Karaoke', 'Koro Channel') #> '{data,song}' as song;
select is((select song ->> 'title' from added), 'Awit Karaoke', 'a video becomes a song');
select is((select (song ->> 'isYouTube')::boolean from added), true, 'that is known to be from YouTube');
select is((select song -> 'durationMs' from added), 'null'::jsonb, 'with an unknown length');
select is(pg_temp.find('aaaaaaaaaaa') #>> '{data,song,id}', (select song ->> 'id' from added), 'the next guest gets the same song');
select is(public.add_youtube_song('aaaaaaaaaaa', 'New name', 'Koro Channel') #>> '{data,song,id}', (select song ->> 'id' from added), 'and adding it twice changes nothing but its name');
select is(pg_temp.search(''), 0, 'a linked song is not in the songbook');
select is(pg_temp.search('name'), 0, 'nor in its search');
select is(jsonb_array_length(public.get_catalog_filters() #> '{data,languages}'), 0, 'nor in its filters');
select is((select public.cmd_reserve_song(ana, gen_random_uuid(), room, (song ->> 'id')::uuid) ->> 'ok' from ids, added), 'true', 'but it can be reserved');

alter table public.songs disable trigger keep_song_number;
update public.songs set updated_at = now() - interval '31 days';
alter table public.songs enable trigger keep_song_number;
select is(pg_temp.find('aaaaaaaaaaa') #> '{data,song}', 'null'::jsonb, 'an old title is asked for again');

update public.songs set status = 'published', title = 'Listed Song';
select is(pg_temp.search('listed'), 1, 'the owner can put a video in the songbook');
select is(public.add_youtube_song('aaaaaaaaaaa', 'Other', 'x') #>> '{data,song,title}', 'Listed Song', 'and a link does not rename it');
update public.songs set status = 'archived';
select is(pg_temp.find('aaaaaaaaaaa') ->> 'code', 'VIDEO_UNAVAILABLE', 'a video that was taken away stays away');

update public.system_settings set value = 'false' where key = 'youtube_enabled';
select is(pg_temp.find('bbbbbbbbbbb') ->> 'code', 'YOUTUBE_OFF', 'the switch stops new links');
update public.system_settings set value = 'true' where key = 'youtube_enabled';
do $$ begin for n in 1..25 loop perform pg_temp.find('ccccccccccc'); end loop; end $$;
select is(pg_temp.find('ccccccccccc') ->> 'code', 'RATE_LIMITED', 'nobody can look up videos without end');

select throws_ok($$ insert into public.media_sources (song_id, mode, rights_record_id, status)
  select s.id, 'native', r.id, 'ready' from public.songs s, public.rights_records r limit 1 $$, '23514', null, 'our own files must have a length');
select ok(not has_function_privilege('authenticated', 'public.add_youtube_song(text, text, text)', 'execute')
  and not has_function_privilege('anon', 'public.find_youtube_song(uuid, uuid, text)', 'execute'), 'browsers cannot call these directly');

select * from finish();
rollback;
