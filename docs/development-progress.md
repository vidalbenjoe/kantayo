# Development Progress

Update this file at the end of every working session.

## Now

| | |
| --- | --- |
| Current phase | Phase 11, reports, rooms and settings |
| State | Built and tested on this computer. Milestone M3, staff can run it |
| Remaining | The five home tests of Phase 8; the list for licensors reviewed by one; where to host (D18); owner approval |

## Phases

| Phase | State |
| --- | --- |
| 0 Planning | Complete, approved 2026-12-23 |
| 1 Foundation | Complete, approved 2026-12-23. Live updates on the TV are confirmed in Phase 3 |
| 2 Sessions | Complete, merged 2026-12-23. No result from the real TV and phones was reported |
| 3 Realtime | Complete, merged 2026-12-23. Live updates on the real TV were not reported |
| 4 Catalogue | Complete, merged 2026-12-23 |
| 5 Queue | Complete, merged 2026-12-23 |
| 6 TV player | Complete, merged 2026-12-23. No result from the real TV was reported |
| 7 Lyrics | Complete, merged 2026-12-24. Word timing on the real TV was not reported |
| 8 Polish | Merged 2026-12-24. The five home tests are still to be held |
| 9 Admin library | Complete, merged 2026-12-24. The owner used it to import about 580 songs |
| 11 Insight | In review |
| 12 to 15 | Not started |
| 10 YouTube songs | Complete for the free beta, merged 2026-12-24. The owner confirmed that songs play on the real TV |

## Decisions made

| # | Decision | Date |
| --- | --- | --- |
| D1 | Architecture approved, with ADRs 0001 to 0013 | 2026-12-23 |
| D2 | Beta supports a laptop over HDMI fully, and TV browsers on Chromium 111+. 2024 sets only if the Phase 1 test succeeds | 2026-12-23 |
| D3 | Hosts can try Kantayo without an account. Buying requires one | 2026-12-23 |
| D4 | "Gabi ng Kantahan" visual direction approved, to be refined on a real TV | 2026-12-23 |
| D5 | Start with 20 to 30 commissioned or directly licensed songs, while enquiring with FILSCAP, OPM producers and Stingray about a paid service | 2026-12-23 |
| D6 | YouTube removed | 2026-12-23 |
| D15 | Support older smart TVs with a separate lightweight player ([ADR-0014](decisions/0014-lightweight-tv-player.md)) | 2026-12-23 |
| D16 | YouTube is built but stays switched off while Kantayo sells access. Replaces D6 | 2026-12-23 |
| D11 | "One-time payment" means a 48-hour Party Pass, sold beside monthly and yearly plans. No lifetime plan or downloadable copy. Replaced by D19 | 2026-12-23 |
| D19 | One paid offer: a one-year pass, paid once with no automatic renewal. The Party Pass and subscriptions are dropped ([ADR-0015](decisions/0015-one-year-pass.md)) | 2026-12-24 |
| D20 | YouTube songs are on during the free beta, from the songbook and pasted links ([ADR-0016](decisions/0016-youtube-in-free-beta.md)). Replaces D16. Its future is decided before the pass goes on sale | 2026-12-24 |
| D21 | Guests can search YouTube inside Kantayo, within Google's daily limit ([ADR-0016](decisions/0016-youtube-in-free-beta.md)) | 2026-12-24 |
| D17 | Access lasts 12 months from payment. Replaces an earlier choice, the same day, of no end date | 2026-12-24 |
| D22 | The code is open source under AGPL-3.0 | 2026-12-25 |

## Decisions awaiting approval

None block Phase 1. Each has a recommendation, which the documents already assume.

| # | Question | Needed by | Recommendation |
| --- | --- | --- | --- |
| D7 | Queue defaults | Phase 5 | 3 songs per guest, no duplicates, first come first served |
| D8 | Who has final say on legal advice and licensing budget? | During Phase 1 | Name one owner |
| D9 | Is the name "Kantayo" free to use as a trademark and domain? | Phase 12 | Check early; not researched in Phase 0 |
| D10 | Filipino interface at beta? | Phase 8 | English with Filipino touches; full translation later |
| D12 | Free tier limits | Phase 14 | 5 songs per session, starter catalogue; adjust after the beta |
| D13 | Prices | Phase 14 | Set after beta interviews and licensing terms |
| D14 | Payment provider | Phase 14; apply around Phase 11 | Xendit or PayMongo |
| D18 | Host on the owner's own server? The owner plans to; the deployment documents still assume Vercel and Supabase | Phase 12 | Compare a rented server with the current plan before changing anything |

## Log

### 2026-12-23: Phase 0

- Workspace was empty and not a Git repository. It was left uninitialised.
- Checked Next.js, Tailwind, Supabase, Vercel, Cloudflare R2, Samsung, LG and YouTube official pages.
- Wrote all planning documents and the proposed ADRs.
- Owner feedback: Kantayo will be sold by one-time payment or by monthly or yearly subscription. Added [monetisation.md](monetisation.md), ADR-0013 and Phases 14 and 15; the owner approved D1 to D6 and D11 and removed YouTube.
- No application code, packages or deployments.
- Development machine: Node 26.15, Docker 29.1.2 and Git present; **pnpm missing**.

### 2026-12-23: Phase 1

- Scaffolded Next.js 16.5, React 19.3, Tailwind 4.3 and TypeScript 5.9, with pinned versions. Installed pnpm 12.30.
- Added enforced feature boundaries, environment validation, design tokens, base components and TV focus movement.
- Added local Supabase on ports 55320 to 55329, one migration that denies browser access by default, and its tests.
- Added the TV check tool and tested Chromium 94, 108, 111 and 159. See [ADR-0009](decisions/0009-tv-browser-support.md).
- Two additions to the plan: `index.server.ts` as a second public file for features, and a plain page for old browsers.

### 2026-12-23: Phase 2

- Rooms with QR codes, PINs, a one-time host code, room rules, locks, removal, expiry and rate limits.
- First screens of the TV player for Chromium 63, and the join and room pages for phones.
- Tests cover every role on every endpoint, simultaneous joins and claims, and a complete evening with a TV and four phones. Removing the locks from the database makes the race tests fail, as it should.
- Found and fixed while testing: a burst of PIN guesses could pass the limit; a name typed before the page had loaded was lost; the TV fell back to Arial.
- Turnstile was left for Phase 12, because it needs a Cloudflare account.

### 2026-12-23: Phase 3

- Room changes are broadcast from the database on private channels. Strangers, other rooms and removed guests cannot listen, and nobody can send.
- One shared, separately tested sync module for phones and TV: snapshots, revisions, heartbeats, and regular checks when live updates are unavailable.
- Measured on one computer: 16 devices received changes in 51 ms at the median and 64 ms at the 95th percentile. Not yet measured over the internet.
- On Chromium 64, the TV page kept one connection for five minutes across repeated sign-in renewals, with sign-ins shortened to two minutes.
- Found and fixed while testing: failed live attempts delayed the regular checks; a phone back from a long outage waited too long to go live; a late answer could hide an outage; one failed request could leave an old PIN on the TV.

### 2026-12-23: Phase 4

- Songs, genres, media sources and rights records. A source cannot exist without a rights record, and songs without current rights never appear.
- Search by title, artist or number, ignoring accents and punctuation. All 200 sampled titles were still found with one wrong letter.
- The songbook on phones, with genre and language filters. Rooms now have two tabs.
- 40 invented sample songs. No commercial titles, lyrics or media.
- Found and fixed while testing: "Try again" after a failed search continued the previous list; a zero byte caused a server error; the search limit was too low for a party on one Wi-Fi; a device whose sign-in no longer exists was stuck on "Reconnecting…".

### 2026-12-23: Phase 5

- The queue engine: reserving, removing, reordering, prioritising, skipping, advancing, failures and history. States and rules are in [queue-engine.md](queue-engine.md).
- Reserve buttons, a Queue tab with host controls, and the next songs on the TV.
- Skipping, advancing and history were brought forward from Phase 6 on the owner's request. Nothing plays yet.
- Changed from the design: reserving never starts a song by itself, the media source is chosen when a song starts, and people who leave take their waiting songs along.

### 2026-12-23: Phase 6

- The TV plays reserved videos one after another, with announcements, controls, recovery and one screen at a time. See [player.md](player.md).
- Hosts control playback and volume from their phones; everyone sees the progress.
- Three generated sample videos. No commercial content.
- YouTube is built and switched off, on the owner's decision (D16).
- `tools/tv-proof` was replaced by the real player and removed.
- Found and fixed while testing: a song that failed while "start" was still being answered could have stopped the evening; YouTube's player was hidden when it started and covered by an invisible layer.

### 2026-12-24: Phase 7

- Readers for LRC, Enhanced LRC and JSON, a timing engine that follows the music, and lyrics on the TV with word, syllable or line colouring.
- Countdown, instrumental breaks, picture, film and own backgrounds, and settings for size, colour, darkness and timing, kept on each TV.
- Three sample songs with our own words and a beep on every word. Their database lyrics are written by the real reader.
- Colour and sound were 17 to 33 ms apart on the development computer. Chromium 64 drew 60 frames a second.
- The menu now has two columns, because another button no longer fitted on wide screens.
- Database tests no longer depend on which rooms exist locally.
- Not built: preloading the next song.

### 2026-12-24: Phase 10, YouTube songs

- YouTube is on for the free beta. Videos the owner chooses are in the songbook, and guests can paste a link to reserve any other.
- `pnpm youtube:add` puts a video in the local songbook until the admin screens exist.
- A **Search YouTube** button on phones, with shared results and a daily limit. Needs `YOUTUBE_API_KEY`.
- Found and fixed while testing: results vanished when the button was pressed while the songbook was still loading.
- The owner found that many songs did not play on the TV. YouTube refuses them at a bare number address, so the TV now offers a named one for tests at home.
- Tried with the real YouTube in current Chrome. Automated tests use a stand-in, so they do not depend on YouTube.

### 2026-12-24: Phase 8

- Landing page, with drafts of the terms, privacy and content pages it links to.
- A **Mine** tab with a person's waiting songs, favourites and recently sung songs.
- A notice on the phone when somebody is next, and when it is their turn.
- Hosts can invite people from their own phone, with a QR code or a link.
- Empty, slow, offline, missing-page and broken-page states that say what to do.
- Found and fixed while testing: screen readers could have missed the turn notice; removing a favourite closed its sheet at once, so a slip could not be undone.
- Not done: moving all texts into one place. It belongs with a Filipino translation (D10).

### 2026-12-24: Phase 9

- An admin area with a password and an authenticator app, apart from the identity used in rooms. See [admin.md](admin.md).
- Songs, permissions, YouTube videos, uploads, lyrics versions, a preview with the real TV page, and import from a spreadsheet.
- The publishing gate is a database trigger, and every change is written to a log that cannot be edited.
- Songs can be imported from a YouTube playlist too, on the owner's request.
- Admin tests remove the songs and accounts they make.
- The local sign-in service now asks for passwords of 12 characters, and allows authenticator apps.

### 2026-12-24: Phase 11

- Reports of songs and rooms, a list for licensors, open rooms that can be ended, and settings. See [admin.md](admin.md#6-reports).
- Every retention rule now runs by itself, and is tested on both sides of its limit.
- Found and fixed while building: the old clean-up of YouTube songs would have failed on songs that had been sung.
- Reports on the development computer also count what automated tests sang.

### 2026-12-25: README

- Rewrote the README as a guide for outside developers, with two screenshots in `docs/images`.
- The owner chose AGPL-3.0 (D22). Added `LICENSE`.
- Outside code is not accepted until there is a contributor agreement, so that Kantayo can still be offered under other terms. Issues are welcome.

## Device test results

| Date | Device | Engine | Result |
| --- | --- | --- | --- |
| 2026-12-23 | Windows laptop, current Chrome | 159 | All checks pass |
| 2026-12-23 | Windows laptop, old Chromium builds | 94, 108, 111 | Engine only. 108 and 111 work; 94 loses styling |
| 2026-12-23 | Windows computer, Edge | 159 | All checks pass |
| 2026-12-23 | **Owner's Samsung TV**, Tizen 5.0 (2019 generation) | **63** | MP3, MP4, WebM, seeking, WebSocket and lyric fill (61 fps) all work. Position updates only about 10 times a second. Remote acts as a mouse pointer; no arrow keys were seen. Too old for the current app. Storage after refresh not finished |
| 2026-12-23 | Owner's Samsung TV, player proof | 63 | Song and lyrics work: 4,321 frames, 6 slow. Phone control worked by polling. Live connection blocked by Windows Firewall in the test setup; fixed, needs a retest |
| 2026-12-23 | Retest after the fix | 159 | The owner reports it works. The saved result and the server log show a live connection only from Edge on the development computer, so live updates on the TV remain unconfirmed |
| 2026-12-24 | Owner's Samsung TV, YouTube songs | 63 | The owner reports that songs which had failed now play at the named address |
