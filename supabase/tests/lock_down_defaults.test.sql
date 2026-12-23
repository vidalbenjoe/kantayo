begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Objects created by future migrations, without any explicit grants.
create table public.probe (id int);
create function public.probe_fn() returns int language sql as 'select 1';
create function private.probe_fn() returns int language sql as 'select 1';

select ok(not has_table_privilege('anon', 'public.probe', 'select'), 'anon cannot read a new table');
select ok(not has_table_privilege('anon', 'public.probe', 'insert'), 'anon cannot write a new table');
select ok(not has_table_privilege('authenticated', 'public.probe', 'select'), 'signed-in users cannot read a new table');
select ok(not has_table_privilege('authenticated', 'public.probe', 'insert'), 'signed-in users cannot write a new table');
select ok(not has_function_privilege('anon', 'public.probe_fn()', 'execute'), 'anon cannot run a new function');
select ok(not has_function_privilege('authenticated', 'public.probe_fn()', 'execute'), 'signed-in users cannot run a new function');
select ok(not has_schema_privilege('anon', 'private', 'usage'), 'anon cannot use the private schema');
select ok(not has_schema_privilege('authenticated', 'private', 'usage'), 'signed-in users cannot use the private schema');

-- Fails as soon as anyone adds a table without Row Level Security.
drop table public.probe;
select is_empty(
  $$ select c.relname
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity $$,
  'every table in public has Row Level Security enabled'
);

select * from finish();
rollback;
