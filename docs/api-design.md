# API Design

Status: Approved 2026-12-23. Schemas live in `src/shared/contracts` and are the source of truth. The sessions endpoints exist since Phase 3, the catalogue since Phase 4, the queue since Phase 5, the player since Phase 6, and favourites and recents since Phase 8.

## 1. Conventions

- Base path `/api/v1`, JSON only, camelCase fields, integer milliseconds.
- Identity comes from the Supabase session cookie, verified on every request. A user or member ID in a request body is never trusted as identity.
- Every session command carries `commandId`, a UUID made by the client once per user action and reused on retry.
- State-changing requests must have an `Origin` matching the app.
- Unknown fields are rejected.

### Success

```json
{ "data": { }, "revision": 42, "serverTime": "2026-12-23T12:00:00.000Z" }
```

`revision` appears on session endpoints only. Public endpoints never look at who is asking, so their answers can be cached.

### Error

```json
{
  "error": {
    "code": "RESERVATION_LIMIT_REACHED",
    "message": "You already have 3 songs waiting.",
    "details": { "limit": 3 },
    "requestId": "req_..."
  }
}
```

Clients branch on `code`. `message` is a safe fallback in plain language.

| HTTP | Codes |
| --- | --- |
| 400 | `INVALID_INPUT` |
| 401 | `NOT_AUTHENTICATED` |
| 403 | `BAD_ORIGIN`, `NOT_A_MEMBER`, `REMOVED`, `HOST_ONLY`, `DISPLAY_ONLY`, `ADMIN_ONLY`, `LEASE_LOST` |
| 404 | `NOT_FOUND`, `INVALID_CODE` |
| 409 | `RESERVATIONS_LOCKED`, `RESERVATION_LIMIT_REACHED`, `DUPLICATE_SONG`, `ITEM_NOT_QUEUED`, `SONG_UNAVAILABLE`, `QUEUE_FULL`, `NOTHING_PLAYING`, `ALREADY_PLAYING`, `PLAYBACK_STALLED`, `JOINING_LOCKED`, `ROOM_FULL` |
| 410 | `SESSION_ENDED` |
| 429 | `RATE_LIMITED`, with `Retry-After` |
| 500, 503 | `INTERNAL`, `UNAVAILABLE` |

An expired code and a wrong code both return `INVALID_CODE`, so responses do not reveal which rooms exist.

## 2. Sessions

| Method and path | Who | Purpose |
| --- | --- | --- |
| `POST /sessions` | Signed-in browser | Create a session and become its display |
| `POST /sessions/join` | Signed-in browser | Join by QR token or PIN |
| `POST /sessions/claim-host` | Signed-in browser | Use the one-time host token |
| `GET /sessions/{id}/snapshot` | Member | Full state. The TV adds `?as=display`, because a phone page may be open in the same browser |
| `POST /sessions/{id}/heartbeat` | Member | Mark present, learn the latest revision |
| `PATCH /sessions/{id}` | Host, display | Name, rules, locks |
| `GET /sessions/{id}/pairing` | Host, display | Current PIN and room token |
| `POST /sessions/{id}/pairing/rotate` | Host, display | New PIN and room token |
| `POST /sessions/{id}/pairing/host-code` | Display | New one-time host token |
| `PATCH /sessions/{id}/members/me` | Member | Change own name |
| `PATCH /sessions/{id}/members/{memberId}` | Host, display | Rename a guest |
| `DELETE /sessions/{id}/members/{memberId}` | Host, display | Remove a guest |
| `POST /sessions/{id}/leave` | Member | Leave |
| `POST /sessions/{id}/end` | Host, display | End |

"Signed-in" includes anonymous sign-in, which happens silently.

**Join request**

```json
{ "pin": "482913", "displayName": "Tita Baby", "commandId": "..." }
```

or `{ "token": "...", "displayName": "...", "commandId": "..." }`.

**Snapshot**

```json
{
  "data": {
    "session": { "id": "...", "name": "Pasko 2026", "status": "active",
      "rules": { "reservationsLocked": false, "joiningLocked": false,
                 "maxActivePerGuest": 3, "allowDuplicateSongs": false } },
    "me": { "memberId": "...", "role": "guest", "displayName": "Tita Baby" },
    "members": [{ "memberId": "...", "role": "host", "displayName": "Kuya Jun", "online": true }],
    "queue": [{ "id": "...", "memberId": "...", "singerName": "Tita Baby",
      "song": { "id": "...", "number": 10023, "title": "...", "artist": "..." } }],
    "playback": { "playbackId": "...", "item": { }, "desiredStatus": "playing",
      "reportedStatus": "playing", "positionMs": 61200,
      "positionReportedAt": "...", "volume": 80, "muted": false,
      "seekSeq": 0, "playerEpoch": 1, "playerOnline": true },
    "channelTopic": "session:{id}:1"
  },
  "revision": 42,
  "serverTime": "..."
}
```

Auth user IDs, the lease and pairing codes are never in the snapshot.

## 3. Queue

| Method and path | Who | Body |
| --- | --- | --- |
| `POST /sessions/{id}/queue` | Member | `songId`, `commandId` |
| `DELETE /sessions/{id}/queue/{itemId}` | Owner, host, display | `commandId` |
| `POST /sessions/{id}/queue/{itemId}/move` | Host, display | `afterItemId` or `null` for first, `commandId` |

"Prioritise" is a move with `afterItemId: null`. A move names a neighbour rather than an index, so it stays correct if the queue changed meanwhile.

## 4. Playback

| Method and path | Who | Body |
| --- | --- | --- |
| `POST /sessions/{id}/playback/control` | Host, display | `action`, `playbackId`, `commandId` |
| `POST /sessions/{id}/playback/advance` | Host, display | `expectedPlaybackId`, `reason`, `playedMs`, `leaseId` for the TV, `commandId` |
| `POST /sessions/{id}/player/claim` | Display | `leaseId`, `takeover`, `commandId`; answers `{ granted, epoch }` |
| `POST /sessions/{id}/player/report` | Display with lease | `leaseId`, `playbackId`, `status`, `positionMs` |
| `GET /sessions/{id}/player/media` | Display with lease | Query: `playbackId`, `leaseId` |

`action` is one of `play`, `pause`, `restart`, `seek` (with `positionMs`), `setVolume` (with `volume`), `mute`, `unmute`.

`reason` is `start`, `completed`, `failed`, `skipped` or `resume`. Hosts may send only the last two. The answer is `{ changed, playbackId }`. See [queue-engine.md](queue-engine.md#4-advancing).

`player/media` returns the `PlayableDescriptor` described in [player.md](player.md), for the current playback only. Phones never receive media URLs.

`POST /sessions/{id}/youtube-songs` takes a `videoId` from any member and answers with a `Song` that can be reserved like others. It needs no `commandId`, because repeating it changes nothing. Errors: `VIDEO_UNAVAILABLE`, `YOUTUBE_OFF`, `YOUTUBE_UNREACHABLE`.

`POST /sessions/{id}/youtube-search` takes `q` from any member and answers with `{ songs }`, up to 15. The word "karaoke" is added when it is missing. Also answers `YOUTUBE_SEARCH_LIMIT`. `GET /catalog/filters` says in `canSearchYouTube` whether searching is set up.

`leaseId` and `playbackId` in the query string are identifiers and useless without the signed-in display's cookie.

## 5. Catalogue

| Method and path | Who | Notes |
| --- | --- | --- |
| `GET /songs?q=&genre=&language=&cursor=` | Public | Available songs, cached for a minute by the network. Sorted by relevance, or by title without `q` |
| `GET /catalog/filters` | Public | Genres and languages with songs |
| `GET /me/favorites` | Signed-in | |
| `PUT` and `DELETE /me/favorites/{songId}` | Signed-in | Naturally idempotent |
| `GET /me/recent` | Signed-in | What this person sang, each song once, up to 30 |

Digits-only `q` matches song number first. Pages hold 30 songs and use cursors.

## 6. Administration

See [admin.md](admin.md). All require both steps of signing in and a row in `app_admins`, checked for each request. Changes are written to `audit_log`.

| Method and path | Purpose |
| --- | --- |
| `GET /admin/me` | Role, and all genres |
| `GET`, `POST /admin/songs`; `GET`, `PATCH /admin/songs/{id}` | Library |
| `POST /admin/songs/{id}/publish`, `/archive` | Publishing gate |
| `POST /admin/songs/{id}/sources`; `PATCH /admin/sources/{id}` | Videos and music |
| `GET /admin/sources/{id}/preview` | What a TV would receive |
| `POST /admin/uploads` | Address for sending one file |
| `POST /admin/uploads/{id}/complete` | Check the file and use it |
| `POST /admin/sources/{id}/lyrics` | Read lyrics, answer with problems, save a version |
| `PATCH /admin/lyrics/{id}` | Choose a version, or shift its times |
| `GET`, `POST /admin/rights`; `PATCH /admin/rights/{id}` | Permissions |
| `POST /admin/imports`; `POST /admin/imports/{id}/commit` | Check a file, then add its songs |
| `POST /admin/playlists` | List the videos of a YouTube playlist |

| Method and path | Purpose |
| --- | --- |
| `GET /admin/reports/songs`, `/usage`, `/history` | `from` and `to` as days, at most 366. Totals, the list for licensors, and song by song |
| `GET /admin/rooms`; `POST /admin/rooms/{id}/end` | Open rooms. Ending is for full admins |
| `GET`, `PATCH /admin/settings` | Changing is for full admins |

Files upload directly from the browser to storage. They never pass through a serverless function.

## 7. Billing (Phase 14)

| Method and path | Who | Purpose |
| --- | --- | --- |
| `GET /billing/plans` | Public | Active plans and prices |
| `POST /billing/checkout` | Permanent account | `planCode`, optional `sessionId`, `commandId`; returns the provider's checkout address |
| `GET /billing/me` | Permanent account | Plan, end date, receipts |
| `POST /billing/webhooks/{provider}` | Provider | Verified by signature; exempt from the Origin check |
| `GET /admin/billing/orders`; `POST /admin/billing/grants`; `DELETE /admin/billing/grants/{id}` | Admin | Support |

New error codes: `ACCOUNT_REQUIRED` (403), `PLAN_LIMIT_REACHED` (409).

## 8. Initial rate limits

Tune during the beta. Philippine mobile and home connections often share public IPs, so IP limits are generous and count failures where possible.

| Action | Limit |
| --- | --- |
| Failed joins | 5 per user per 10 minutes; 30 per IP per 10 minutes |
| Failed joins, whole service | Alert, then require a Turnstile check |
| Session creation | 5 per user and 20 per IP per hour |
| Host claim failures | 5 per user per 10 minutes |
| Session commands | 60 per user per minute |
| Catalogue search | 600 per IP per minute, as a whole party shares one address |
