# ADR-0004: Database broadcasts with revisions and snapshots

Status: Accepted · 2026-12-23

## Context
Devices need updates within a second and must survive sleep, poor signal and lost messages.

## Decision
Commands broadcast from Postgres on one private channel per session. Events carry full slices and a revision. Clients that detect a gap fetch a snapshot. Heartbeats reveal missed events.

## Consequences
- A lost message causes a delay, never lasting disagreement.
- Clients need one small reducer and no merge logic.
- Queue events repeat the whole queue; a 100-song queue is still far below the size limit.

## Alternatives
- **Postgres Changes:** exposes table structure, needs read policies on each table, and scales less well.
- **Client broadcasts:** cannot be trusted.
- **Presence:** costs messages for each device and is tightly limited.
- **Polling only:** simple but slow; kept as the fallback.
- **Broadcast Replay:** useful, but snapshots already cover recovery.

## Revisit when
Queue events become large or message cost becomes significant.
