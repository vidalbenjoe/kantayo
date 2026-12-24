# ADR-0006: Media providers and playback engines

Status: Accepted · 2026-12-23. YouTube was switched on for the free beta by [ADR-0016](0016-youtube-in-free-beta.md) on 2026-12-24

## Context
Sources differ in delivery, rules and capability. Future formats must not affect the queue or remote.

## Decision
A server **provider** resolves a source to a `PlayableDescriptor`. A browser **engine** plays that kind of descriptor. The MVP has a storage provider with native-audio and file-video engines.

YouTube is **built but switched off**. The owner first removed it (D6), because sessions will be sold and YouTube forbids charging users to watch embedded videos, and later the same day chose to build it and leave it off (D16). It must stay off while Kantayo sells access.

## Consequences
- New formats add a descriptor and engine only.
- Engines differ in ability, so the interface reads their capabilities.
- The catalogue depends entirely on content StrataLabs owns, commissions or licenses.

## Alternatives
- **YouTube embeds:** fastest catalogue, but incompatible with paid sessions and native lyrics.

## Revisit when
A licensor's API is contracted.
