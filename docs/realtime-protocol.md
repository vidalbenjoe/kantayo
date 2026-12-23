# Realtime Protocol

Status: Approved 2026-12-23.

## 1. Transport

- Supabase Realtime Broadcast, sent from Postgres with `realtime.send()` inside the command's transaction.
- One private channel per session: `session:{sessionId}:{channelEpoch}`.
- Browsers may only listen. All commands use the [HTTP API](api-design.md).
- "Allow public access" is turned off in Realtime settings, as [private channels require](https://supabase.com/docs/guides/realtime/authorization).

Broadcasts are treated as **best effort**. Nothing is correct only because a message arrived.

## 2. Envelope

```json
{ "v": 1, "revision": 43, "serverTime": "2026-12-23T12:00:01.000Z", "data": { } }
```

Each event carries the complete replacement for one slice of state, not a difference. Applying it twice is harmless.

One command increases `revision` by exactly one and sends exactly one event. If a command changes two slices, both travel in the same `state.changed` event.

## 3. Events

| Event | Data | Sent when |
| --- | --- | --- |
| `state.changed` | Any of `session`, `queue`, `playback`, `members` | A command changes room state |
| `channel.moved` | None | A guest was removed; refetch the snapshot for the new topic |
| `session.ended` | `reason` | The session ends |

`state.changed` slices use the same shapes as the snapshot. Pairing codes are never broadcast; displays and hosts fetch them.

### What triggers each slice

| Trigger | Slices |
| --- | --- |
| Reserve, cancel, move | `queue` |
| Advance | `queue`, `playback` |
| Control, player claim | `playback` |
| TV reports a status change | `playback` |
| Join, rename, host claim | `members` |
| Rules or locks | `session` |

Heartbeats and routine position reports do **not** broadcast and do not raise the revision.

## 4. Client algorithm

```mermaid
flowchart TD
    A[Sign in] --> S[Fetch snapshot]
    S --> B[Subscribe to its topic and buffer events]
    B --> C[Fetch snapshot again]
    C --> D[Apply buffered events newer than the snapshot]
    D --> E{Next event revision}
    E -- Same or older --> F[Ignore]
    E -- Exactly plus one --> G[Apply]
    E -- Gap --> C
    F --> E
    G --> E
```

The second snapshot closes the gap between reading state and being subscribed.

Refetch the snapshot when:
- an event skips a revision;
- the socket reconnects;
- the page becomes visible again;
- a heartbeat returns a newer revision;
- `channel.moved` arrives (then resubscribe).

Refetches caused by an event wait a random 0 to 500 ms so a full room does not call at once.

## 5. Heartbeats

| Device | Interval | Purpose |
| --- | --- | --- |
| Phone, while visible | 60 seconds | Online status; detects missed events |
| TV | 15 seconds through `player/report` | Position, player online, missed events |

A member is online if seen in the last 150 seconds; a player, in the last 40 seconds. These derive from timestamps when a snapshot is read, so there is no offline event. Host screens refetch periodically to show guests who left.

Realtime Presence is not used. It multiplies messages by the number of devices and allows only [5 presence calls per client per 30 seconds](https://supabase.com/docs/guides/realtime/limits).

## 6. Playback position

Phones show progress by extrapolating:

`position = positionMs + (now + clockOffset - positionReportedAt)` while `reportedStatus` is `playing`.

`clockOffset` comes from `serverTime`. This is accurate enough for a progress bar. It is never used for lyrics, which follow the TV's own media element.

## 7. Host control round trip

```mermaid
sequenceDiagram
    participant H as Host phone
    participant S as Server
    participant T as TV
    H->>S: control pause
    S-->>T: state.changed, desiredStatus paused
    S-->>H: state.changed, desiredStatus paused
    T->>T: Pause media
    T->>S: report paused with position
    S-->>H: state.changed, reportedStatus paused
```

The phone shows the desired state at once and a subtle pending mark until the report arrives. After 5 seconds without a report it says the TV is not responding.

## 8. Single active player

Each TV tab creates a `leaseId`. Claiming makes it the only one allowed to report or fetch media.

- Refresh in the same tab: the lease is kept in session storage and resumes.
- A second screen: asks "Play here instead?". On confirmation the first screen receives `LEASE_LOST` on its next report and stops. Until then, up to 15 seconds of double audio is possible; so claiming also raises `playerEpoch` in the `playback` slice, and the old screen usually stops at once.

## 9. Volume and cost

[Billing](https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages) counts one message sent plus one per recipient.

Assumptions: 16 devices, 45 songs in three hours, about 6 events per song.

- Per session: 45 × 6 × 17 ≈ 4,600 messages.
- 1,000 sessions a month: about 4.6 million, inside Supabase Pro's 5 million.
- Free plan: [200 connections](https://supabase.com/docs/guides/realtime/limits), so about 12 such rooms at once.
- Pro: 500 peak connections included, about 31 rooms, then $10 per 1,000.

## 10. Known platform behaviours

- Access is [cached for the connection](https://supabase.com/docs/guides/realtime/authorization). A removed guest could keep listening until their token expires. Raising `channel_epoch` moves everyone else to a new topic immediately.
- Supabase documents a case where database broadcasts are [dropped until a client has connected](https://supabase.com/kb/troubleshooting/realtime-messages-not-arriving) and created that day's partition. Heartbeats cover it.
- Broadcast Replay exists but is not needed, because snapshots already recover state.

## 11. Versioning

Clients ignore unknown events and fields. A breaking change raises `v`; clients seeing a higher `v` prompt for a refresh.
