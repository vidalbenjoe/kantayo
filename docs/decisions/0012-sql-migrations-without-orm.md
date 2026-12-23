# ADR-0012: SQL migrations and generated types, no ORM

Status: Accepted · 2026-12-23

## Context
Important logic is in Postgres functions, policies, partial indexes and locks, which ORMs express poorly.

## Decision
Write migrations in SQL using the Supabase CLI. Call functions with `supabase-js` and generated TypeScript types. Validate `jsonb` results with Zod.

## Consequences
- One source of truth for the schema and full use of Postgres.
- Contributors need SQL knowledge.
- Admin queries are slightly more verbose.

## Alternatives
- **Drizzle:** good fit for typed queries, but would duplicate the schema definition here.
- **Prisma:** more tooling and less control over the features we rely on.

## Revisit when
Admin reporting queries become hard to maintain.
