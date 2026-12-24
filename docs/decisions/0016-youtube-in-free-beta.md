# ADR-0016: YouTube songs during the free beta

Status: Accepted by the owner on 2026-12-24 (D20), extended the same day with searching YouTube (D21). Changes the YouTube part of [ADR-0006](0006-media-provider-model.md); the rest of that record stands.

## Context

Kantayo has no licensed catalogue yet, so guests have nothing real to sing. YouTube has many karaoke videos, but its policy says apps [must not charge users to watch content in an embedded YouTube player](https://developers.google.com/youtube/terms/developer-policies). Nothing is sold during the beta.

## Decision

- YouTube songs are on while Kantayo is free.
- **Before anything is sold, YouTube must be switched off, or be free for every host without limits.** The owner decides which. Phase 14 may not launch without this.
- The owner chooses the videos in the songbook. Guests find them with the normal search.
- Guests can also paste a YouTube link in the search box and reserve that video. It stays out of the songbook.
- Guests can search YouTube from the songbook when `YOUTUBE_API_KEY` is set. Without it, a link opens YouTube with the same words.
- Google allows [100 searches a day](https://developers.google.com/youtube/v3/determine_quota_cost) by default for all of Kantayo. So a search happens only when somebody presses the button, results are shared by everyone for 7 days, one room may use 40 a day, and Kantayo stops at 95.

## Consequences

- A real party is possible before licences exist.
- Lyrics are those in the video. Kantayo never draws anything over YouTube's player.
- YouTube shows advertisements, and any video can disappear or be blocked.
- A guest can paste any video, not only karaoke. Hosts can remove it from the queue.
- Titles of pasted links come from YouTube's public oEmbed address, which needs no key. YouTube's details are asked for again after 30 days, and songs that nobody reserved are then deleted.
- More than 100 searches a day needs Google's approval, which includes a review of the app. YouTube also forbids copying its search experience without adding something of value; reserving in a shared queue is our answer, but the review decides.
- Whether a karaoke video on YouTube has the right licences is its uploader's matter, but it can affect Kantayo's reputation. A lawyer should look at this and at the wording of the terms.

## Alternatives

- **Searching while people type, as in the songbook:** would use up a day's searches in minutes.
- **Free for everyone, for ever:** allowed, but gives away much of what the pass would sell.
- **Keeping it off:** safest, with nothing real to sing.

## Revisit when

The one-year pass is about to go on sale, or licensed songs are enough.
