# ADR-0003: Supabase anonymous users for guests and hosts

Status: Accepted · 2026-12-23

## Context
Guests must join without accounts, yet private channels, ownership and favourites need a stable identity.

## Decision
Each browser signs in anonymously and silently. Hosts and TVs do the same. Room power comes from membership rows, never from the account type. Only admins, and hosts who buy a plan, have permanent accounts. A purchase converts the existing anonymous user, keeping its ID ([ADR-0013](0013-host-paid-entitlements.md)).

## Consequences
- Works directly with Realtime authorisation.
- Default limit of 30 sign-ins per hour per IP must be raised, with Turnstile added.
- Anonymous users count toward active users as far as the documentation indicates, and need scheduled cleanup.
- Clearing browser data loses favourites and membership.

## Alternatives
- **Own signed guest tokens:** full control, but we would maintain signing, refresh and Realtime integration ourselves.
- **Host accounts required:** better recovery, but friction at the moment of highest excitement.

## Revisit when
Free hosts want history across devices, or venues need staff accounts.
