# ADR-0010: One player lease per session

Status: Accepted · 2026-12-23

## Context
A session might be open on two screens, or in two tabs. Two players would double the audio and both report song endings.

## Decision
Each TV tab holds a random lease ID. The database stores one active lease per session. Only that lease may report playback or fetch media. Taking over requires confirmation on the new screen.

## Consequences
- Clear ownership and safe refreshes.
- The TV page and the remote can share a browser, because the lease belongs to the tab and not the user.
- Brief double audio is possible during takeover.

## Alternatives
- **Allow several displays:** useful for venues, but needs a mirror mode. Can be added as lease-free viewers.
- **Lock to the user:** fails with two tabs.

## Revisit when
Multi-screen venues are planned.
