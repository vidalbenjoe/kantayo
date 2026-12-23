# ADR-0005: Commands through route handlers only

Status: Accepted · 2026-12-23

## Context
Browsers could call Postgres functions directly through Supabase. That is faster but bypasses IP rate limits, validation and logging in the app.

## Decision
Browsers send commands to Next.js route handlers. Handlers verify the user, origin, input and limits, then call `cmd_*` functions that only the server key may execute. The verified user ID is passed as a parameter, and the function still checks all permissions.

## Consequences
- One documented, testable, portable public contract.
- One extra network hop, kept small by placing both in Singapore.
- A bug that passes the wrong user ID would be serious, so only one helper may supply it.

## Alternatives
- **Direct function calls with Row Level Security:** fewer hops, but abuse limits become weak.
- **Server Actions:** convenient for forms, but awkward as a stable contract for the TV, retries and tests. Allowed in admin forms only if this path proves cumbersome, through a new ADR.

## Revisit when
Measured command latency misses the one-second target.
