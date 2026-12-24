# Architecture Decision Records

An ADR records one significant decision and why it was made. The owner accepted records 0001 to 0013 on 2026-12-23.

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](0001-modular-monolith.md) | One modular Next.js application | Accepted |
| [0002](0002-postgres-authoritative-queue.md) | Postgres is authoritative, one lock per session | Accepted |
| [0003](0003-anonymous-identity.md) | Supabase anonymous users for guests and hosts | Accepted |
| [0004](0004-realtime-broadcast-with-revisions.md) | Database broadcasts with revisions and snapshots | Accepted |
| [0005](0005-command-path.md) | Commands through route handlers only | Accepted |
| [0006](0006-media-provider-model.md) | Media providers and playback engines | Accepted |
| [0007](0007-lyrics-document-and-clock.md) | One lyrics format, media position as clock | Accepted |
| [0008](0008-media-storage.md) | Supabase Storage first, R2 for video at scale | Accepted |
| [0009](0009-tv-browser-support.md) | Chromium 111 baseline, HDMI recommended | Accepted |
| [0010](0010-single-player-lease.md) | One player lease per session | Accepted |
| [0011](0011-rights-publishing-gate.md) | No publishing without a rights record | Accepted |
| [0012](0012-sql-migrations-without-orm.md) | SQL migrations and generated types, no ORM | Accepted |
| [0013](0013-host-paid-entitlements.md) | Hosts pay; access through entitlements | Accepted; offers superseded by 0015 |
| [0014](0014-lightweight-tv-player.md) | A separate lightweight TV player | Accepted, live updates on TV to confirm |
| [0015](0015-one-year-pass.md) | One-year pass, paid once | Accepted |
| [0016](0016-youtube-in-free-beta.md) | YouTube songs during the free beta | Accepted |

## Adding one

Copy the headings of any record: Context, Decision, Consequences, Alternatives, Revisit when. Number in order. Do not rewrite an accepted record; add a new one that supersedes it.
