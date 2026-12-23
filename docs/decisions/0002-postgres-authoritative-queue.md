# ADR-0002: Postgres is authoritative, one lock per session

Status: Accepted · 2026-12-23

## Context
Many phones act on one queue at once. Serverless functions share no memory. Limits, duplicates and ordering must hold under races.

## Decision
Every session change is a Postgres function that first locks the session row, then checks permissions and rules, applies the change, raises the revision and records the command ID, all in one transaction.

## Consequences
- Races are resolved by the database, and rules can be tested directly.
- Commands in one room run one at a time; different rooms do not block each other.
- Core logic is in SQL, which needs its own tests and careful review.

## Alternatives
- **Optimistic concurrency:** many retries in exactly the bursts we expect.
- **Serializable isolation:** correct, but requires retry handling everywhere.
- **Redis or an in-memory room server:** another system and a second source of truth.

## Revisit when
Rooms have hundreds of active participants, or lock waits appear in monitoring.
