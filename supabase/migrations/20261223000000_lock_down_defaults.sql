-- Browsers get nothing by default. See docs/database-design.md section 6.

-- Helpers used by policies live here. This schema is not exposed by the API.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Tables, sequences and functions created later start with no browser access.
alter default privileges in schema public
  revoke all on tables from anon, authenticated;
alter default privileges in schema public
  revoke all on sequences from anon, authenticated;

-- PostgreSQL grants EXECUTE on new functions to PUBLIC. That built-in default
-- can only be removed globally, not per schema.
alter default privileges
  revoke execute on functions from public;
alter default privileges in schema public
  revoke execute on functions from anon, authenticated;
