begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

create temp table ids (tv uuid, guest uuid, room uuid);
insert into ids values (gen_random_uuid(), gen_random_uuid(), null);
update ids set room = (
  public.cmd_create_session(tv, gen_random_uuid(), 'Room', 'ip') #>> '{data,sessionId}')::uuid;

create function pg_temp.join_by_pin() returns text language sql as $$
  select public.cmd_join_session(guest, gen_random_uuid(), 'Ana', 'ip', p.pin) ->> 'code'
  from ids join public.session_pairings p on p.session_id = ids.room $$;
create function pg_temp.claim() returns text language sql as $$
  select public.cmd_claim_host(guest, gen_random_uuid(), 'Ana', room, p.host_claim_version) ->> 'code'
  from ids join public.session_pairings p on p.session_id = ids.room $$;

select matches((select pin from public.session_pairings p join ids on p.session_id = room)::text,
  '^[0-9]{6}$', 'a PIN has six digits');

-- Codes run out
update public.session_pairings set host_claim_expires_at = now() - interval '1 second';
select is(pg_temp.claim(), 'INVALID_CODE', 'a host code stops working after its time');

update public.session_pairings set pin_expires_at = now() - interval '1 second';
select is(pg_temp.join_by_pin(), 'INVALID_CODE', 'an expired PIN does not work');
select ok((select (public.get_session_pairing(tv, room) ->> 'ok')::boolean from ids),
  'looking at the code succeeds');
select ok((select pin_expires_at > now() from public.session_pairings p join ids on p.session_id = room),
  'looking at an expired PIN replaces it');
select is(pg_temp.join_by_pin(), null, 'the new PIN works');

-- Rooms run out, even before housekeeping has run
update public.karaoke_sessions set expires_at = now() - interval '1 second';
select is((select public.get_session_snapshot(tv, room, true) ->> 'code' from ids),
  'SESSION_ENDED', 'an idle room has ended');
select is(pg_temp.claim(), 'INVALID_CODE', 'nobody can become host of an idle room');

-- Housekeeping
insert into public.rate_limits (bucket, window_start)
values ('old', now() - interval '25 hours'), ('new', now());
select private.run_housekeeping();
select is((select status from public.karaoke_sessions s join ids on s.id = room), 'ended',
  'housekeeping ends idle rooms');
select is_empty('select 1 from public.session_pairings', 'and frees their codes');
select is((select count(*)::int from public.rate_limits where bucket in ('old', 'new')), 1,
  'and deletes only old counters');
select is((select count(*)::int from cron.job where jobname = 'kantayo-housekeeping'), 1,
  'housekeeping is scheduled');

select * from finish();
rollback;
