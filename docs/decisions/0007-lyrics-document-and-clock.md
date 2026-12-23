# ADR-0007: One lyrics format, media position as clock

Status: Accepted · 2026-12-23

## Context
Lyrics arrive as LRC, Enhanced LRC or JSON, and must stay in time through buffering, pausing and seeking.

## Decision
Convert every format to one validated `LyricsDocument` at upload. During playback, compute the display purely from the document and the media element's position. Lyrics belong to a media source because timing fits one recording.

## Consequences
- One renderer, and timing logic testable without a browser.
- No accumulated drift.
- Coarse position updates on some browsers need limited smoothing.
- A second recording of a song needs its own timing.

## Alternatives
- **Parse on the TV:** repeats work on the weakest device and finds errors at the party.
- **Timers per line:** drift and break on seek.
- **WebVTT cues:** event timing is too coarse for smooth word highlighting.
- **Canvas:** possible, but loses text layout and accessibility. Keep as a performance fallback.

## Revisit when
Real TVs miss the performance target.
