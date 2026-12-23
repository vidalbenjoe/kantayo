begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

create temp table ids (tv uuid, guest uuid, stranger uuid, room uuid);
insert into ids values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), null);
update ids set room = (
  public.cmd_create_session(tv, gen_random_uuid(), 'Room', 'ip') #>> '{data,sessionId}')::uuid;
grant select on ids to authenticated;

create function pg_temp.last_message(out topic text, out event text, out payload jsonb)
language sql as $$
  select m.topic, m.event, m.payload from realtime.messages m, ids
  where m.topic like 'session:' || room || ':%'
  order by (m.payload ->> 'revision')::bigint desc limit 1 $$;
create function pg_temp.messages() returns int language sql as $$
  select count(*)::int from realtime.messages m, ids where m.topic like 'session:' || room || ':%' $$;
create function pg_temp.revision() returns bigint language sql as $$
  select revision from public.karaoke_sessions s join ids on s.id = room $$;

select is(pg_temp.messages(), 0, 'creating a room announces nothing, as nobody listens yet');

select public.cmd_join_session(guest, gen_random_uuid(), 'Ana', 'ip', p.pin)
from ids join public.session_pairings p on p.session_id = room;
select is((select event from pg_temp.last_message()), 'state.changed', 'joining is announced');
select is((select payload #>> '{data,members,0,displayName}' from pg_temp.last_message()), 'Ana',
  'with the new list of people');
select is((select (payload ->> 'revision')::bigint from pg_temp.last_message()), pg_temp.revision(),
  'and the revision the room now has');
select ok((select payload::text from pg_temp.last_message()) not like '%' || (select guest from ids) || '%',
  'but never anyone''s user id');

select public.cmd_rotate_code(tv, gen_random_uuid(), room) from ids;
select ok((select payload::text from pg_temp.last_message()) not like
  '%' || (select pin from public.session_pairings p join ids on p.session_id = room) || '%',
  'a new PIN is not in the message');
select is((select (payload #>> '{data,session,codeVersion}')::int from pg_temp.last_message()), 2,
  'only the fact that it changed');

-- Repeating a command must not announce it twice
create temp table again as select gen_random_uuid() as id;
select public.cmd_update_session(tv, id, room, '{"joiningLocked": true}') from ids, again;
create temp table counted as select pg_temp.messages() as n;
select public.cmd_update_session(tv, id, room, '{"joiningLocked": true}') from ids, again;
select is(pg_temp.messages(), (select n from counted), 'a repeated command is announced once');
select is(pg_temp.messages()::bigint, pg_temp.revision() - 2,
  'every change after creation sent exactly one message');

-- Who may listen
create function pg_temp.may_listen(p_user uuid, p_topic text) returns boolean language plpgsql as $$
declare allowed boolean;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user)::text, true);
  select private.can_read_topic(p_topic) into allowed;
  return allowed;
end $$;
select ok((select pg_temp.may_listen(guest, 'session:' || room || ':1') from ids), 'a member may listen');
select ok((select pg_temp.may_listen(tv, 'session:' || room || ':1') from ids), 'so may the TV');
select ok((select not pg_temp.may_listen(stranger, 'session:' || room || ':1') from ids), 'a stranger may not');
select ok((select not pg_temp.may_listen(guest, 'session:' || room || ':2') from ids), 'nobody may guess the next channel');
select ok((select not pg_temp.may_listen(guest, 'session:' || repeat('-', 36) || ':1') from ids), 'nonsense is refused');

-- Removing someone
select public.cmd_remove_member(tv, gen_random_uuid(), room, m.id)
from ids join public.session_members m on m.session_id = room and m.user_id = guest;
select is((select topic || ' ' || event || ' ' || (payload ->> 'data') from pg_temp.last_message()),
  (select 'session:' || room || ':1 channel.moved {}' from ids), 'the old channel hears only that it moved');
select ok((select not pg_temp.may_listen(guest, 'session:' || room || ':2') from ids),
  'a removed person may not follow');

update public.karaoke_sessions set expires_at = now() - interval '1 second';
select private.run_housekeeping();
select is((select event from pg_temp.last_message()), 'session.ended', 'an idle room says goodbye');

select * from finish();
rollback;
