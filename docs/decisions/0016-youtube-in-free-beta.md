# ADR-0016: YouTube songs during the free beta

Status: Accepted by the owner on 2026-12-24 (D20). Changes the YouTube part of [ADR-0006](0006-media-provider-model.md); the rest of that record stands.

## Context

Kantayo has no licensed catalogue yet, so guests have nothing real to sing. YouTube has many karaoke videos, but its policy says apps [must not charge users to watch content in an embedded YouTube player](https://developers.google.com/youtube/terms/developer-policies). Nothing is sold during the beta.

## Decision

- YouTube songs are on while Kantayo is free.
- **Before anything is sold, YouTube must be switched off, or be free for every host without limits.** The owner decides which. Phase 14 may not launch without this.
- The owner chooses the videos in the songbook. Guests find them with the normal search.
- Guests can also paste a YouTube link in the search box and reserve that video. It stays out of the songbook.
- Kantayo does not search YouTube itself. A link opens YouTube with the same words.

## Consequences

- A real party is possible before licences exist.
- Lyrics are those in the video. Kantayo never draws anything over YouTube's player.
- YouTube shows advertisements, and any video can disappear or be blocked.
- A guest can paste any video, not only karaoke. Hosts can remove it from the queue.
- Titles come from YouTube's public oEmbed address, which needs no key. They are asked for again after 30 days.
- Whether a karaoke video on YouTube has the right licences is its uploader's matter, but it can affect Kantayo's reputation. A lawyer should look at this and at the wording of the terms.

## Alternatives

- **Searching all of YouTube in Kantayo:** needs a Google key, and allows [100 searches a day](https://developers.google.com/youtube/v3/determine_quota_cost) by default for all rooms together. Possible later.
- **Free for everyone, for ever:** allowed, but gives away much of what the pass would sell.
- **Keeping it off:** safest, with nothing real to sing.

## Revisit when

The one-year pass is about to go on sale, or licensed songs are enough.
