begin;
create extension if not exists pgtap with schema extensions;
select plan(69);

-------------------------------------------------------------------------- helpers
-- Every room in this test has the same player.
alter table public.session_playback alter player_lease_id set default '00000000-0000-4000-8000-000000000001';
create temp table ids (tv uuid, ana uuid, ben uuid, room uuid);
insert into ids values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), null);
update ids set room = (public.cmd_create_session(tv, gen_random_uuid(), 'Room', 'ip') #>> '{data,sessionId}')::uuid;
select public.cmd_join_session(u.id, gen_random_uuid(), u.name, 'ip', p.pin)
from ids join public.session_pairings p on p.session_id = room,
  lateral (values (ana, 'Ana'), (ben, 'Ben')) u (id, name);

create temp table rights as with r as (
  insert into public.rights_records (licensor, basis, reference, valid_from) values ('test', 'owned', 'x', '2020-01-01') returning id
) select * from r;
create temp table picks as with s as (
  insert into public.songs (title, artist, language, status)
  select chr(64 + n), 'x', 'fil', 'published' from generate_series(1, 26) n returning id, title
), m as (
  insert into public.media_sources (song_id, mode, duration_ms, rights_record_id, status)
  select s.id, 'embedded_lyrics_video', 200000, rights.id, 'ready' from s, rights returning id
), a as (
  insert into public.media_assets (media_source_id, kind, path, mime_type, bytes)
  select m.id, 'video', 'x.mp4', 'video/mp4', 1 from m
) select s.id, s.title from s, (select count(*) from m) done;

create function pg_temp.code(answer jsonb) returns text language sql as $$ select coalesce(answer ->> 'code', 'OK') $$;
create function pg_temp.reserve(who uuid, song text, command uuid default gen_random_uuid()) returns text language sql as $$
  select pg_temp.code(public.cmd_reserve_song(who, command, room, picks.id)) from ids, picks where picks.title = song $$;
create function pg_temp.item(song text) returns uuid language sql as $$
  select i.id from public.queue_items i join picks on picks.id = i.song_id join ids on i.session_id = room
  where picks.title = song order by i.status = 'queued' desc, i.status = 'playing' desc, i.created_at desc limit 1 $$;
create function pg_temp.cancel(who uuid, song text) returns text language sql as $$
  select pg_temp.code(public.cmd_cancel_item(who, gen_random_uuid(), room, pg_temp.item(song))) from ids $$;
create function pg_temp.move(who uuid, song text, after text) returns text language sql as $$
  select pg_temp.code(public.cmd_move_item(who, gen_random_uuid(), room, pg_temp.item(song),
    case when after is not null then pg_temp.item(after) end)) from ids $$;
create function pg_temp.current() returns uuid language sql as $$
  select playback_id from public.session_playback p join ids on p.session_id = room $$;
create function pg_temp.advance(who uuid, reason text, expected uuid default pg_temp.current()) returns text language sql as $$
  select pg_temp.code(public.cmd_advance(who, gen_random_uuid(), room, expected, reason, 1000, '00000000-0000-4000-8000-000000000001')) from ids $$;
create function pg_temp.queue() returns text language sql as $$
  select coalesce(string_agg(picks.title, '' order by i.position), '') from public.queue_items i
  join picks on picks.id = i.song_id join ids on i.session_id = room where i.status = 'queued' $$;
create function pg_temp.playing() returns text language sql as $$
  select picks.title from public.queue_items i join picks on picks.id = i.song_id join ids on i.session_id = room
  where i.status = 'playing' $$;
create function pg_temp.status(song text) returns text language sql as $$
  select status from public.queue_items where id = pg_temp.item(song) $$;
create function pg_temp.set_rule(changes jsonb) returns void language sql as $$
  select public.cmd_update_session(tv, gen_random_uuid(), room, changes) from ids $$;
create function pg_temp.offer(song text, status text) returns void language sql as $$
  update public.media_sources m set status = offer.status from picks where m.song_id = picks.id and picks.title = song $$;
-- The command limit is tested elsewhere.
create function pg_temp.fresh() returns void language sql as $$ delete from public.rate_limits $$;

---------------------------------------------------------------------- reservations
select is(pg_temp.reserve(ana, 'A'), 'OK', 'a guest reserves a song') from ids;
select is(pg_temp.reserve(ben, 'B'), 'OK', 'and so does another') from ids;
select pg_temp.reserve(ana, 'C') from ids;
select is(pg_temp.queue(), 'ABC', 'songs wait in the order they came');
select is((select m.display_name from public.queue_items i join public.session_members m on m.id = i.member_id
  where i.id = pg_temp.item('B')), 'Ben', 'each belongs to the guest who asked');

select is(pg_temp.reserve(ben, 'A'), 'DUPLICATE_SONG', 'a waiting song cannot be reserved again') from ids;
select pg_temp.set_rule('{"allowDuplicateSongs": true}');
select is(pg_temp.reserve(ben, 'A'), 'OK', 'unless the host allows it') from ids;
select pg_temp.cancel(ben, 'A') from ids;
select pg_temp.set_rule('{"allowDuplicateSongs": false}');

select pg_temp.reserve(ana, 'D') from ids;
select is(pg_temp.reserve(ana, 'E'), 'RESERVATION_LIMIT_REACHED', 'a fourth waiting song is too many') from ids;
select pg_temp.set_rule('{"maxActivePerGuest": 4}');
select is(pg_temp.reserve(ana, 'E'), 'OK', 'until the host raises the limit') from ids;
select is(pg_temp.reserve(tv, song), 'OK', 'the TV has no limit: ' || song) from ids, (values ('F'), ('G'), ('H'), ('I'), ('J')) v (song);

select pg_temp.set_rule('{"reservationsLocked": true}');
select is(pg_temp.reserve(ben, 'K'), 'RESERVATIONS_LOCKED', 'guests cannot reserve while locked') from ids;
select is(pg_temp.reserve(tv, 'K'), 'OK', 'but the host side can') from ids;
select is(pg_temp.cancel(ana, 'E'), 'OK', 'and guests can still give up a song') from ids;
select pg_temp.set_rule('{"reservationsLocked": false}');

select pg_temp.offer('L', 'broken');
select is(pg_temp.reserve(ben, 'L'), 'SONG_UNAVAILABLE', 'a song that cannot be played cannot be reserved') from ids;
select is(pg_temp.code(public.cmd_reserve_song(ben, gen_random_uuid(), room, gen_random_uuid())), 'SONG_UNAVAILABLE',
  'nor one that does not exist') from ids;
select is(pg_temp.code(public.cmd_reserve_song(gen_random_uuid(), gen_random_uuid(), room, picks.id)), 'NOT_A_MEMBER',
  'nor by a stranger') from ids, picks where title = 'M';

create temp table again as select gen_random_uuid() as id;
select pg_temp.reserve(ben, 'M', again.id) from ids, again;
select is(pg_temp.reserve(ben, 'M', again.id), 'OK', 'a repeated request gets the same answer') from ids, again;
select is(pg_temp.queue(), 'ABCDFGHIJKM', 'and adds nothing');

-------------------------------------------------------------------------- ordering
select is(pg_temp.move(ana, 'M', null), 'HOST_ONLY', 'guests cannot reorder') from ids;
select pg_temp.move(tv, 'M', null) from ids;
select is(pg_temp.queue(), 'MABCDFGHIJK', 'prioritising puts a song first');
select pg_temp.move(tv, 'M', 'K') from ids;
select is(pg_temp.queue(), 'ABCDFGHIJKM', 'moving after the last puts it last');
select pg_temp.move(tv, 'K', 'A') from ids;
select is(pg_temp.queue(), 'AKBCDFGHIJM', 'moving up');
select pg_temp.move(tv, 'A', 'C') from ids;
select is(pg_temp.queue(), 'KBCADFGHIJM', 'moving down');
select pg_temp.move(tv, 'C', 'B') from ids;
select is(pg_temp.queue(), 'KBCADFGHIJM', 'moving to where it already is changes nothing');
select is(pg_temp.move(tv, 'C', 'C'), 'INVALID_INPUT', 'a song cannot follow itself') from ids;
select is(pg_temp.code(public.cmd_move_item(tv, gen_random_uuid(), room, gen_random_uuid(), null)), 'NOT_FOUND', 'an unknown song cannot move') from ids;
select is(pg_temp.cancel(ben, 'A'), 'HOST_ONLY', 'guests cannot remove the songs of others') from ids;
select is(pg_temp.cancel(tv, 'A'), 'OK', 'the host can') from ids;
select is(pg_temp.cancel(tv, 'A'), 'ITEM_NOT_QUEUED', 'but not twice') from ids;
select is(pg_temp.queue(), 'KBCDFGHIJM', 'the rest close up');

---------------------------------------------------------------------------- playing
select pg_temp.fresh();
select is(pg_temp.advance(tv, 'completed'), 'NOTHING_PLAYING', 'nothing can end before it starts') from ids;
select is(pg_temp.advance(tv, 'skipped'), 'NOTHING_PLAYING', 'or be skipped') from ids;
select is(pg_temp.advance(ana, 'start'), 'DISPLAY_ONLY', 'a guest cannot start the music') from ids;
select is(pg_temp.advance(tv, 'start'), 'OK', 'the TV can') from ids;
select is(pg_temp.playing() || ' ' || pg_temp.queue(), 'K BCDFGHIJM', 'the first song plays and leaves the queue');
select is(pg_temp.advance(tv, 'start'), 'ALREADY_PLAYING', 'only one song plays at a time') from ids;
select is(pg_temp.reserve(ben, 'K'), 'DUPLICATE_SONG', 'the song being sung counts as a duplicate') from ids;
select is(pg_temp.cancel(tv, 'K'), 'ITEM_NOT_QUEUED', 'and is ended by skipping, not by removing') from ids;
select is(pg_temp.move(tv, 'B', 'K'), 'ITEM_NOT_QUEUED', 'nothing can be placed after it') from ids;

create temp table was as select pg_temp.current() as playback;
select is(pg_temp.advance(tv, 'completed'), 'OK', 'the song ends') from ids;
select is(pg_temp.advance(tv, 'skipped', was.playback), 'OK', 'a skip for the same song arrives late') from ids, was;
select is(pg_temp.playing() || ' ' || pg_temp.queue(), 'B CDFGHIJM', 'and does not skip the next one');
select is(pg_temp.advance(ana, 'skipped'), 'HOST_ONLY', 'guests cannot skip') from ids;
select pg_temp.advance(tv, 'skipped') from ids;
select is(array[pg_temp.status('K'), pg_temp.status('B')], array['done', 'skipped'], 'each song remembers how it ended');
select is((select array_agg(b.status || ' ' || b.singer_name || ' ' || coalesce(b.played_ms::text, '-') order by b.status)
  from public.playbacks b join ids on b.session_id = room),
  array['active Ana -', 'completed TV 1000', 'skipped Ben 1000'], 'the history says who sang and how it ended');

-------------------------------------------------------------------------- failures
select pg_temp.fresh();
select pg_temp.offer('D', 'broken'), pg_temp.offer('F', 'disabled');
select pg_temp.advance(tv, 'completed') from ids;
select is(pg_temp.playing(), 'G', 'songs withdrawn since they were reserved are passed over');
select is(pg_temp.status('D') || pg_temp.status('F'), 'failedfailed', 'and marked as failed');
select is((select private.playback_json(room) #>> '{problem,title}' from ids), 'F', 'the room learns which song had a problem');
select is((select private.playback_json(room) #>> '{problem,reason}' from ids), 'unavailable', 'and why');
select is((select consecutive_failures::int from public.session_playback p join ids on p.session_id = room), 0,
  'which says nothing about the player');

select pg_temp.advance(tv, 'failed') from ids;
select pg_temp.advance(tv, 'failed') from ids;
select is(pg_temp.playing(), 'I', 'after a failure the next song plays');
select pg_temp.advance(tv, 'failed') from ids;
select is(pg_temp.playing(), null, 'after three in a row it stops');
select is(pg_temp.queue(), 'JM', 'and keeps the songs that are left');
select is((select private.playback_json(room) ->> 'stalled' from ids), 'true', 'the room is told');
select is(pg_temp.advance(tv, 'start'), 'PLAYBACK_STALLED', 'the TV cannot go on by itself') from ids;
select is(pg_temp.advance(ben, 'resume'), 'HOST_ONLY', 'nor can a guest') from ids;
select is(pg_temp.advance(tv, 'resume'), 'OK', 'a host decides to go on') from ids;
select is(pg_temp.playing() || (select private.playback_json(room) ->> 'stalled' from ids), 'Jfalse', 'and it does');
select pg_temp.advance(tv, 'failed') from ids;
select pg_temp.advance(tv, 'completed') from ids;
select is((select consecutive_failures::int from public.session_playback p join ids on p.session_id = room), 0,
  'one good song clears the count');
select is(pg_temp.playing(), null, 'an empty queue leaves the room quiet');

------------------------------------------------------------------- people and endings
select pg_temp.fresh();
select pg_temp.reserve(ana, 'N'), pg_temp.reserve(ben, 'O'), pg_temp.reserve(ana, 'P') from ids;
select public.cmd_leave_session(ana, gen_random_uuid(), room) from ids;
select is(pg_temp.queue(), 'O', 'people who leave take their songs along');
select pg_temp.advance(tv, 'start') from ids;
select pg_temp.reserve(ben, 'Q') from ids;
select public.cmd_end_session(tv, gen_random_uuid(), room) from ids;
select is((select array_agg(distinct i.status order by i.status) from public.queue_items i join ids on i.session_id = room
  where i.status in ('queued', 'playing')), null, 'ending the session leaves nothing waiting');
select is((select b.status from public.playbacks b where b.queue_item_id = pg_temp.item('O')),
  'ended', 'and closes the history');

----------------------------------------------------------- impossible state changes
create temp table refused (step text);
do $$
declare
  from_status text; to_status text; item uuid; playback uuid; singer uuid; room_id uuid; song uuid;
begin
  select id into song from picks where title = 'Z';
  foreach from_status in array array['queued', 'playing', 'done', 'skipped', 'failed', 'removed'] loop
    foreach to_status in array array['queued', 'playing', 'done', 'skipped', 'failed', 'removed'] loop
      continue when from_status = to_status;
      insert into public.karaoke_sessions (name, created_by) values ('x', gen_random_uuid()) returning id into room_id;
      insert into public.session_members (session_id, user_id, role, display_name)
      values (room_id, gen_random_uuid(), 'guest', 'x') returning id into singer;
      insert into public.queue_items (session_id, song_id, member_id, status, position, fail_reason)
      values (room_id, song, singer, from_status, case when from_status = 'queued' then 1 end,
        case when from_status = 'failed' then 'playback' end) returning id into item;
      begin
        update public.queue_items set status = to_status, position = case when to_status = 'queued' then 1 end,
          fail_reason = case when to_status = 'failed' then 'playback' end where id = item;
      exception when raise_exception then insert into refused values (from_status || '>' || to_status);
      end;
    end loop;
  end loop;
  foreach from_status in array array['completed', 'skipped', 'failed', 'ended'] loop
    insert into public.playbacks (song_id, singer_name, status, ended_at) values (song, 'x', from_status, now()) returning id into playback;
    begin
      update public.playbacks set status = 'active', ended_at = null where id = playback;
    exception when raise_exception then insert into refused values ('playback ' || from_status || '>active');
    end;
  end loop;
end $$;
select is((select count(*)::int from refused where step not like 'playback%'), 24,
  'of 30 possible changes to a reservation, only the 6 legal ones work');
select is((select count(*)::int from refused where step like 'playback%'), 4, 'a finished playback cannot start again');

------------------------------------------------------------------- random commands
create temp table broken_rules (step int, rule text);
create temp table tally (command text, code text);
do $$
declare
  tv uuid := gen_random_uuid(); people uuid[] := array[gen_random_uuid(), gen_random_uuid(), gen_random_uuid()];
  who uuid; room_id uuid; code text; what text; one uuid; other uuid; expected uuid; before bigint; after bigint;
begin
  perform setseed(0.42);
  room_id := (public.cmd_create_session(tv, gen_random_uuid(), 'Random', 'r') #>> '{data,sessionId}')::uuid;
  foreach who in array people loop
    perform public.cmd_join_session(who, gen_random_uuid(), 'x', 'r', p.pin) from public.session_pairings p where p.session_id = room_id;
  end loop;
  for step in 1..3000 loop
    if step % 20 = 0 then delete from public.rate_limits; end if;
    -- Songs come and go while the room is in use.
    if random() < 0.05 then
      update public.media_sources set status = case when random() < 0.3 then 'broken' else 'ready' end
      where song_id = (select id from picks order by random() limit 1);
    end if;
    who := case when random() < 0.4 then tv else people[1 + floor(random() * 3)::int] end;
    select id into one from public.queue_items where session_id = room_id order by random() limit 1;
    select id into other from public.queue_items where session_id = room_id and status = 'queued' order by random() limit 1;
    select playback_id into expected from public.session_playback where session_id = room_id;
    if random() < 0.1 then expected := gen_random_uuid(); end if;
    select revision into before from public.karaoke_sessions where id = room_id;
    what := (array['reserve', 'reserve', 'reserve', 'cancel', 'move', 'advance', 'advance'])[1 + floor(random() * 7)::int];
    code := pg_temp.code(case what
      when 'reserve' then public.cmd_reserve_song(who, gen_random_uuid(), room_id, (select id from picks order by random() limit 1))
      when 'cancel' then public.cmd_cancel_item(who, gen_random_uuid(), room_id, one)
      when 'move' then public.cmd_move_item(who, gen_random_uuid(), room_id, one, case when random() < 0.7 then other end)
      else public.cmd_advance(who, gen_random_uuid(), room_id, expected,
        (array['completed', 'completed', 'failed', 'start', 'start', 'skipped', 'resume'])[1 + floor(random() * 7)::int], 5, '00000000-0000-4000-8000-000000000001') end);
    select revision into after from public.karaoke_sessions where id = room_id;
    insert into tally values (what, code);

    insert into broken_rules
    select step, 'positions are 1, 2, 3 and so on' where (
      select array_agg(position order by position) is distinct from array_agg(place::int order by place)
      from (select position, row_number() over (order by position) as place from public.queue_items
            where session_id = room_id and status = 'queued') q)
    union all
    select step, 'the playing song, the active playback and the room agree' where (
      select array[(select id from public.queue_items where session_id = room_id and status = 'playing')::text,
        (select playback_id from public.session_playback where session_id = room_id)::text]) is distinct from (
      select array[(select queue_item_id from public.playbacks where session_id = room_id and status = 'active')::text,
        (select id from public.playbacks where session_id = room_id and status = 'active')::text])
    union all
    select step, 'no song waits twice' where exists (
      select 1 from public.queue_items where session_id = room_id and status in ('queued', 'playing') group by song_id having count(*) > 1)
    union all
    select step, 'a refused command changes nothing' where code <> 'OK' and before <> after
    union all
    select step, 'a command raises the revision by one at most' where after - before not in (0, 1);
  end loop;
end $$;
select diag('3,000 random commands: ' || (select string_agg(command || ' ' || code || ' ' || n, ', ' order by command, n desc)
  from (select command, code, count(*) as n from tally group by 1, 2) t));
select is_empty('select rule, count(*), min(step) from broken_rules group by rule', 'no random command ever breaks a rule');

select * from finish();
rollback;
