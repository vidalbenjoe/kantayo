# Database Design

Status: Approved 2026-12-23. This is a design, not a tested migration. Phase 2 onward turns it into migrations.

## 1. Principles

- All tables have Row Level Security enabled and grant no writes to browser roles.
- Session changes happen only in `cmd_*` functions, executable only by the server.
- Every session command locks the `karaoke_sessions` row first. One lock order means no deadlocks between commands.
- Times are `timestamptz`; media times are integer milliseconds.
- Primary keys are UUIDs. `song_number` is the only human-facing number.

## 2. Relationships

```mermaid
erDiagram
    KARAOKE_SESSIONS ||--|| SESSION_PAIRINGS : has
    KARAOKE_SESSIONS ||--|| SESSION_PLAYBACK : has
    KARAOKE_SESSIONS ||--o{ SESSION_MEMBERS : includes
    KARAOKE_SESSIONS ||--o{ QUEUE_ITEMS : contains
    KARAOKE_SESSIONS ||--o{ PLAYBACKS : records
    KARAOKE_SESSIONS ||--o{ COMMAND_LOG : deduplicates
    SESSION_MEMBERS ||--o{ QUEUE_ITEMS : reserves
    SONGS ||--o{ QUEUE_ITEMS : requested
    SONGS ||--o{ PLAYBACKS : played
    QUEUE_ITEMS ||--o| PLAYBACKS : becomes
    GENRES ||--o{ SONGS : groups
    SONGS ||--o{ MEDIA_SOURCES : playable_as
    RIGHTS_RECORDS ||--o{ MEDIA_SOURCES : authorises
    MEDIA_SOURCES ||--o{ MEDIA_ASSETS : uses
    MEDIA_SOURCES ||--o{ LYRICS_TRACKS : timed_by
    SONGS ||--o{ FAVORITES : saved
```

Lyrics belong to a media source, not a song, because timings only fit one specific recording.

## 3. Tables

### Sessions

**karaoke_sessions**

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| name | text | 1 to 60 characters |
| status | text | `active`, `ended` |
| revision | bigint | Increases by one per change |
| channel_epoch | int | Part of the Realtime topic; raised when a guest is removed |
| created_by | uuid | `auth.users.id` |
| joining_locked | boolean | |
| reservations_locked | boolean | |
| max_active_per_guest | smallint | Default 3 |
| allow_duplicate_songs | boolean | Default false |
| last_activity_at, expires_at, ended_at, created_at | timestamptz | |

**session_pairings** (never readable by browsers)

| Column | Type | Notes |
| --- | --- | --- |
| session_id | uuid PK, FK | |
| pin | char(6) | Unique among active pairings |
| room_version | int | Raising it invalidates the room QR |
| host_claim_version | int | Raised after each successful claim |
| host_claim_expires_at | timestamptz | 10 minutes after display |
| pin_expires_at | timestamptz | |
| code_version | int | Raised with every new PIN, so screens know to fetch it |

The PIN is stored readable because the TV must redisplay it, and hashing six digits adds no real protection. The row is deleted when the session ends.

**session_members**

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | Public identity inside the room |
| session_id | uuid FK | |
| user_id | uuid | Never sent to other members |
| role | text | `display`, `host`, `guest` |
| display_name | text | 1 to 24 characters |
| joined_at, last_seen_at | timestamptz | |
| left_at, removed_at | timestamptz | Someone who left may return as a guest. Someone removed may not |

Uniqueness: one `display` row and one person row (`host` or `guest`) per user per session. This allows the TV page and the remote to be open in the same browser.

### Queue and playback

**queue_items**

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| session_id, song_id, member_id | uuid FK | |
| media_source_id | uuid FK | Chosen when reserved |
| singer_name | text | Copied so later renames do not alter history |
| status | text | `queued`, `playing`, `done`, `skipped`, `removed`, `failed` |
| position | int | Meaningful only while `queued`; renumbered inside the lock |
| created_at, updated_at | timestamptz | |

**session_playback** (one row per session)

| Column | Type | Notes |
| --- | --- | --- |
| session_id | uuid PK, FK | |
| playback_id | uuid FK, null | Null means idle |
| desired_status | text | `playing`, `paused` |
| reported_status | text | `idle`, `loading`, `playing`, `paused`, `buffering`, `error` |
| position_ms, position_reported_at | int, timestamptz | Last report from the TV |
| seek_to_ms, seek_seq | int, int | A new `seek_seq` tells the TV to seek once |
| volume, muted | smallint, boolean | 0 to 100 |
| player_lease_id | uuid | The single screen allowed to play |
| player_user_id | uuid | |
| player_epoch | int | Raised when another screen takes over |
| player_last_seen_at | timestamptz | |
| consecutive_failures | smallint | |

**playbacks** (history): `id`, `session_id`, `queue_item_id`, `song_id`, `media_source_id`, `singer_name`, `started_at`, `ended_at`, `end_reason` (`completed`, `skipped`, `failed`, `session_ended`), `played_ms`.

**command_log**: primary key (`user_id`, `command_id`), `session_id`, `command_type`, `result jsonb`, `created_at`. The session is not in the key because creating a room has none yet. Kept for 24 hours.

### Catalogue

**songs**: `id`, `song_number` (unique, from a sequence, never reused), `title`, `artist`, `language`, `genre_id`, `release_year`, `is_explicit`, `status` (`draft`, `published`, `archived`), `title_key` and `search_text` (generated for sorting and search), timestamps. A trigger refuses any change to a song number.

**genres**: `id`, `slug`, `name`, `sort_order`.

**media_sources**

| Column | Type | Notes |
| --- | --- | --- |
| id, song_id | uuid | |
| provider | text | `storage`; more can be added |
| mode | text | `embedded_lyrics_video`, `native` |
| external_ref | text | Provider's own ID, for future providers |
| duration_ms | int | |
| rights_record_id | uuid FK | Required to publish |
| priority | smallint | Lowest usable source wins |
| status | text | `draft`, `ready`, `disabled`, `broken` |

**media_assets**: `id`, `media_source_id`, `kind` (`instrumental`, `video`, `background_image`, `background_video`), `storage_provider`, `bucket`, `path`, `mime_type`, `bytes`, `sha256`, `status`.

**lyrics_tracks**: `id`, `media_source_id`, `version`, `granularity` (`line`, `word`, `syllable`), `document jsonb`, `source_format`, `offset_ms`, `is_active`, `created_at`. One active track per source.

**rights_records**: `id`, `licensor`, `basis` (`owned`, `commissioned`, `licensed`, `public_domain`, `platform_embed`), `reference`, `territories text[]`, `covers text[]`, `valid_from`, `valid_until`, `notes`.

**favorites**: primary key (`user_id`, `song_id`), `created_at`.

### Operations

- **app_admins**: `user_id` PK, `role` (`admin`, `editor`).
- **import_jobs**: `id`, `created_by`, `status`, `total`, `succeeded`, `failed`, `report jsonb`, timestamps.
- **audit_log**: `id`, `actor_id`, `action`, `entity`, `entity_id`, `detail jsonb`, `created_at`.
- **system_settings**: `key` PK, `value jsonb`, `updated_by`, `updated_at`.
- **rate_limits**: `bucket` PK, `window_start`, `count`. A window starts at its first hit, so a limit cannot be doubled by waiting for the clock.

### Paid access (Phase 14)

Added by migration when that phase begins.

- **plans**: `code` PK, `kind` (`pass`, `prepaid`, `subscription`), `price_centavos`, `currency`, `duration`, `limits jsonb`, `is_active`. A price change creates a new plan row, so old orders stay accurate.
- **orders**: `id`, `user_id`, `plan_code`, `amount_centavos`, `currency`, `status` (`pending`, `paid`, `failed`, `refunded`), `provider`, `provider_ref` (unique per provider), timestamps.
- **subscriptions**: `id`, `user_id`, `plan_code`, `provider`, `provider_ref`, `status`, `current_period_end`, `cancel_at_period_end`.
- **entitlements**: `id`, `user_id`, `plan_code`, `source` (`order`, `subscription`, `grant`), `source_id`, `activated_at`, `ends_at` (null means no end), `revoked_at`. An unused Party Pass has no `activated_at`.
- **payment_events**: primary key (`provider`, `event_id`), `type`, `payload jsonb`, `processed_at`.
- **karaoke_sessions** gains `entitlement_id` and `limits jsonb`, fixed when the plan is applied.

## 4. Important indexes

| Index | Purpose |
| --- | --- |
| `session_pairings(pin)` unique | PIN lookup and collision prevention |
| `queue_items(session_id, position) where status = 'queued'` | Next song |
| `queue_items(session_id) where status = 'playing'` unique | At most one playing item |
| `session_members(session_id, user_id) where role = 'display'` unique | One display row per user |
| `session_members(session_id, user_id) where role in ('host','guest')` unique | One person row per user |
| `songs(search_text)` trigram GIN | Typo-tolerant search |
| `songs(title_key, song_number) where status = 'published'` | Browsing in order, page by page |
| `playbacks(song_id, started_at)` | Popular songs |

`search_text` holds lower-case, accent-stripped title and artist, so "nino" matches "Niño".

## 5. Command functions

Functions return `{ ok, revision, data }` or `{ ok: false, code, details }`. They raise errors only for bugs, because an error would undo the counting of a failed attempt.

Locks are always taken in this order: user, network address, room. The first two make attempts from one source wait in line, so a burst of guesses cannot slip past a limit.

| Function | Purpose |
| --- | --- |
| `cmd_create_session` | Session, pairing, display member, playback row, lease |
| `cmd_join_session` | Validate code, lock and expiry; add or restore guest |
| `cmd_claim_host` | Check version and expiry, then raise the version |
| `cmd_update_session`, `cmd_rotate_code`, `cmd_remove_member`, `cmd_end_session` | Host administration |
| `cmd_reserve_song`, `cmd_cancel_item`, `cmd_move_item` | Queue |
| `cmd_advance` | Finish the current song and start the next |
| `cmd_control_playback` | Desired state, volume, seek |
| `cmd_report_playback` | TV reports, checked against the lease |
| `cmd_claim_player` | Take or renew the player lease |
| `search_songs`, `get_catalog_filters` | The songbook. The only way to read it |
| `touch_session_member` | Heartbeat: mark present, return the revision |
| `get_session_snapshot` | Complete state for one member |

### Reservation, step by step

1. Lock the session row and confirm it is active.
2. If `command_id` is already logged, return the stored result.
3. Confirm active membership.
4. Check reservations are open, the guest is below the limit, and the duplicate rule. Hosts bypass the first two.
5. Confirm the song is published with a usable source whose rights are current.
6. Insert at the end of the queue.
7. If nothing is playing and a TV is connected, start it.
8. Raise `revision`, broadcast the new queue, log the command, return.

### Why `cmd_advance` cannot skip two songs

The caller sends the `playback_id` it believes is current. Under the lock, if that is no longer the current playback, the function changes nothing and returns the present state. So when the TV reports "ended" at the same moment the host taps Skip, only one advance happens.

```sql
-- Sketch of the core of cmd_advance
select * into s from karaoke_sessions where id = p_session_id for update;
select * into p from session_playback where session_id = p_session_id;
if p.playback_id is distinct from p_expected_playback_id then
  return current_state(p_session_id);  -- already advanced
end if;
-- close current playback, pick lowest position queued item,
-- mark it playing, insert playbacks row, bump revision, broadcast
```

### Which songs exist for users

`private.available_songs` is the only definition: published, with a `ready` source whose rights are current. Rights last until the end of their final day in the Philippines. Search uses it now, and reservations must use it in Phase 5.

### How search ranks

Exact number, exact title, title beginning, number beginning, then songs where every word of the search begins a word in the title or artist. Only if nothing contains the words do similar spellings appear. Measured with 10,000 generated songs on the development computer: about 12 ms at the median, under 55 ms at the 95th percentile.

## 6. Row Level Security

| Object | Browser access |
| --- | --- |
| Session, queue and playback tables | None. Reads come from the snapshot endpoint |
| `session_pairings`, `command_log`, `rate_limits`, `rights_records` | None |
| Catalogue tables | None directly. Served by the catalogue API |
| `realtime.messages` | `select` only, for active members of the session named in the topic |

```sql
-- Members may listen, nobody may send from a browser
create policy "members receive session events"
on realtime.messages for select to authenticated
using (
  extension = 'broadcast'
  and private.can_read_topic((select realtime.topic()))
);
```

`private.can_read_topic` is a `security definer` function with a fixed `search_path`, in a schema the API does not expose. It checks membership, `removed_at` and `channel_epoch`.

Row Level Security is still enabled everywhere so that an accidental grant fails closed.

## 7. Retention

Scheduled with `pg_cron`, which also works when self-hosted.

| Data | Rule |
| --- | --- |
| Sessions without activity for 6 hours | Ended automatically |
| Pairings | Deleted when a session ends |
| Command log, rate limits | 24 hours |
| Members and queue of ended sessions | 30 days |
| Playbacks | Kept; singer name cleared after 30 days |
| Paying accounts and purchase records | Never deleted by cleanup. Retention period set with an accountant |
| Anonymous users | Deleted after 60 days without activity. Supabase does [not do this automatically](https://supabase.com/docs/guides/auth/auth-anonymous) |

Favourites belong to an anonymous user, so they disappear with it. The interface must say favourites are saved on this device.

## 8. Migrations

- SQL files in `supabase/migrations`, forward only, reviewed like code.
- Destructive changes use two releases: stop using, then remove.
- Types are generated from the local database; CI fails if they are stale.
