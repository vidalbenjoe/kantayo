# System Architecture

Status: Approved 2026-12-23. Rationale lives in [decisions/](decisions/README.md).

## 1. Shape of the system

One modular Next.js application, one Postgres database, one real-time channel per session. Browsers render all media.

```mermaid
flowchart LR
    subgraph Clients
        TV[TV player]
        PH[Guest and host phones]
        AD[Admin dashboard]
    end
    subgraph Vercel
        APP[Next.js pages]
        API[Route handlers]
    end
    subgraph Supabase
        AUTH[Auth]
        DB[(Postgres)]
        RT[Realtime]
        ST[Storage]
    end
    TV --> APP
    PH --> APP
    AD --> APP
    TV --> API
    PH --> API
    AD --> API
    API --> DB
    DB --> RT
    RT --> TV
    RT --> PH
    TV -. sign in .-> AUTH
    PH -. sign in .-> AUTH
    ST -- signed URL --> TV
```

### Three rules that define the design

1. **Commands go up over HTTP; state comes down over Realtime.** Clients never broadcast to each other.
2. **Postgres decides.** Every change to a session happens in one transaction holding that session's row lock.
3. **The TV owns time.** The server decides *what* should play; the TV's media element decides *where in the song* we are.

## 2. Who is authoritative for what

| State | Authority | Others |
| --- | --- | --- |
| Queue order and contents | Postgres | Display what they receive |
| Current song | Postgres | TV loads it |
| Desired play/pause, volume | Postgres, set by the host | TV applies it |
| Actual play state and position | TV media element, reported to Postgres | Phones extrapolate between reports |
| Lyric highlight | TV media element, read every frame | Never sent over the network |
| Permissions | Postgres membership rows | UI only hides what is not allowed |

## 3. Command path

```mermaid
sequenceDiagram
    participant C as Client
    participant R as Route handler
    participant D as Postgres function
    participant T as Realtime
    C->>R: POST command with commandId
    R->>R: Verify JWT, origin, input, rate limit
    R->>D: Call function with verified user id
    D->>D: Lock session row
    D->>D: Check membership, rules, commandId
    D->>D: Apply change, increase revision
    D->>T: Queue broadcast in the same transaction
    D-->>R: Result and new revision
    R-->>C: Response
    T-->>C: Changed slice with revision
```

- Database functions are executable only by the server's secret key, so rate limits cannot be bypassed by calling the database directly ([ADR-0005](decisions/0005-command-path.md)).
- Clients recover from lost messages by comparing revisions ([realtime-protocol.md](realtime-protocol.md)).

## 4. Module layout

Folders marked by later phases appear when first needed.

```text
kantayo/
├─ CLAUDE.md
├─ README.md
├─ docs/
├─ src/
│  ├─ app/                     # Routing and composition only
│  │  ├─ (marketing)/          # Landing, legal pages
│  │  ├─ join/                 # QR and PIN entry
│  │  ├─ room/[sessionId]/     # Phone remote and host controls
│  │  ├─ admin/                # Administration
│  │  └─ api/v1/               # Route handlers
│  ├─ features/
│  │  ├─ sessions/
│  │  ├─ catalog/
│  │  ├─ queue/
│  │  ├─ playback/
│  │  ├─ lyrics/
│  │  ├─ media/
│  │  └─ admin/
│  ├─ shared/
│  │  ├─ ui/                   # Design system, shadcn/ui components
│  │  ├─ contracts/            # Zod schemas for API and events
│  │  ├─ client/               # Browser API calls and sign-in, used by phones and TV
│  │  └─ lib/                  # Small pure helpers
│  ├─ tv/                      # TV player for old browsers, built into public/tv
│  └─ server/                  # Supabase clients, auth, logging, rate limits
├─ supabase/
│  ├─ migrations/
│  ├─ seed.sql
│  └─ tests/                   # Database tests
├─ tests/e2e/                  # Playwright
└─ public/
```

Inside a feature:

| Folder | Contains | May import |
| --- | --- | --- |
| `domain/` | Pure types and rules, no React, no I/O | `shared/lib`, `shared/contracts` |
| `server/` | Use cases and database calls | `domain`, `src/server` |
| `ui/` | Components and hooks | `domain`, `shared/ui` |
| `index.ts` | Public surface that is safe in the browser | Its own folders |
| `index.server.ts` | Public surface for server code, so it never reaches a browser bundle | Its own folders |

Features import each other only through these two files. Lint rules enforce it, and `tests/architecture/` proves the rules work. Folders are created when first needed, not in advance.

## 5. Module responsibilities

| Module | Owns | Does not own |
| --- | --- | --- |
| `sessions` | Create, pair, claim, membership, rules, heartbeat, snapshot | Queue ordering |
| `catalog` | Songs, search, filters, favourites, recents | Media files |
| `queue` | Reserve, cancel, reorder, lock, eligibility | Playback state |
| `playback` | Current song, advance, transport commands, player lease | Rendering media |
| `media` | Provider adapters, playable descriptors, signed URLs | Lyric timing |
| `lyrics` | Parsers, canonical document, timing engine, renderer | Audio |
| `billing` (Phase 14) | Plans, checkout, webhooks, entitlements | Room behaviour |
| `admin` | Library screens, imports, rights; analytics in Phase 11 | Rules enforced elsewhere |

## 6. Technology evaluation

Checked against official sources on 2026-12-23. Pin exact versions in Phase 1.

| Technology | Verdict | Notes |
| --- | --- | --- |
| Next.js App Router | Keep | [16.5](https://nextjs.org/blog/next-16-5) is the newest release found. `proxy.ts` replaces the deprecated `middleware.ts`. New apps enable Cache Components by default. Officially supports [Chrome 111+](https://nextjs.org/docs/architecture/supported-browsers). |
| TypeScript strict | Keep, version 5 | `noUncheckedIndexedAccess` is on. TypeScript 7 exists, but the lint tools support only versions below 6.1. |
| Tailwind CSS v4 | Keep, with care on TV | Core depends on [Chrome 111+](https://tailwindcss.com/docs/compatibility). See section 7. |
| shadcn/ui | Keep the approach, not the defaults | Its generated buttons are 32 px tall and use `color-mix()`. Components in `src/shared/ui` use the same base library, Base UI, with our own tokens and 48 px targets. The TV has its own components. |
| Supabase Postgres | Keep | Transactions and row locks solve the queue problem directly. |
| Supabase Auth | Keep | Anonymous sign-in gives guests a real identity. Default limit is [30 per hour per IP](https://supabase.com/docs/guides/auth/rate-limits), which a party on one Wi-Fi can reach. It is configurable. |
| Supabase Realtime | Keep, Broadcast only | [Broadcast from the database](https://supabase.com/docs/guides/realtime/broadcast) on private channels. Avoid Postgres Changes and Presence. |
| Supabase Storage | Keep for MVP | Move hosted video to Cloudflare R2 when egress cost justifies it ([ADR-0008](decisions/0008-media-storage.md)). |
| Supabase API keys | Use the new ones | Legacy `anon` and `service_role` keys are [being deprecated in early 2027](https://supabase.com/docs/guides/api/api-keys). |
| Vercel | Keep | Place functions in Singapore beside the database. |
| Vitest, Playwright | Keep | Add Supabase database tests for queue functions. |
| pnpm | Keep | Exact versions, pinned in `package.json`. |
| ORM | Do not add | Logic lives in SQL functions; generated types are enough ([ADR-0012](decisions/0012-sql-migrations-without-orm.md)). |
| Zod | Add | One schema per command and event, shared by client and server. |

### Alternatives considered

| Alternative | Why not now |
| --- | --- |
| Convex or Firebase | Good real-time model, but weaker fit for SQL reporting, self-hosting and row-level locking |
| Dedicated WebSocket server or Durable Objects | Another stateful service to run; unnecessary at this message volume |
| Native TV apps | Best device support, but store review and several codebases. Revisit after the beta |

## 7. TV browser support

This is the largest technical constraint in the project.

| TV model year | Samsung Tizen | LG webOS | Meets Chrome 111+? |
| --- | --- | --- | --- |
| 2026 | Chromium 130 | Chromium 132 | Yes |
| 2025 | Chromium 120 | Chromium 120 | Yes |
| 2024 | Chromium 108 | Chromium 108 | No |
| 2023 | Chromium 94 | Chromium 94 | No |

Sources: [Samsung](https://developer.samsung.com/smarttv/develop/specifications/web-engine-specifications.html), [LG](https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine). These list web-app engines; a TV's browser app can differ, so real devices must be tested.

| Tier | Devices | Commitment |
| --- | --- | --- |
| 1 | Current Chrome or Edge on a laptop or mini PC connected by HDMI | Fully supported and tested |
| 2 | TV browsers on Chromium 111+ | Supported, tested on real sets |
| 3 | Chromium 108 | Works in engine tests; confirm on a real 2024 set |
| None | Older engines | `public/unsupported.html`, recommending HDMI |

**Update, 2026-12-23:** the TV screens become a separate lightweight page built for Chromium 63 ([ADR-0014](decisions/0014-lightweight-tv-player.md)). Once it is proven on a real TV, Tier 2 covers Chromium 63 and later, and the table above applies only to the Next.js pages.

Two related browser rules:
- Audio cannot start without user input. The Start press on the TV unlocks playback; after a refresh the TV may need one more press.
- Computers sleep. The player requests a screen wake lock where the browser supports it.

## 8. Failure behaviour

| Failure | Behaviour |
| --- | --- |
| Phone loses connection | Keep showing last state marked "Reconnecting", then refresh the snapshot |
| Realtime message lost | Heartbeat reveals a newer revision, client refetches |
| Realtime unavailable | Fall back to polling the snapshot every 5 seconds |
| TV loses connection | Current song keeps playing from its buffer; advance retries until online |
| TV refreshes | Reclaims its lease and resumes the current song near its last reported position |
| Second TV opens | It becomes the player only after confirmation; the first one stops |
| Media fails | One retry with a fresh URL, then mark failed and advance |
| Three failures in a row | Stop advancing and ask the host, so a network fault does not burn the queue |

## 9. Extension points

| Future feature | Prepared by | Deliberately not built |
| --- | --- | --- |
| CDG, MIDI | `PlayableDescriptor.kind` and engine registry | Parsers and synthesiser |
| Pitch and tempo | Native engine can route audio through Web Audio | Processing |
| Scoring | `playbacks` gives each performance an identity | Score tables |
| Duet mode | Optional `part` on lyric lines | UI |
| Singer rotation | Queue ordering isolated in one database function | Alternative policies |
| Sync editor | Versioned canonical lyrics document | Editor |
| Themes | Design tokens | Theme management |
| Multi-tenant, multi-room | Sessions are already isolated; an `organization_id` can be added by migration | Tenant columns |
| Paid plans, Phase 14 | Session limits kept in one place; accounts convertible from anonymous users ([ADR-0013](decisions/0013-host-paid-entitlements.md)) | Billing module |
| Self-hosted | Standard Node output, Postgres jobs, no Vercel-only services | Docker images |
