# Product Requirements

Status: Approved 2026-12-23. Requirement IDs are stable; reference them in code reviews, tests and the [roadmap](development-roadmap.md).

## 1. Vision

Kantayo is a web-based karaoke and videoke platform by StrataLabs Technologies. A television shows the lyrics; every phone in the room is a songbook and a remote.

**Tagline:** Kanta tayo, kahit saan.

## 2. Audience

| Priority | Who | What they need |
| --- | --- | --- |
| MVP | Filipino households and friends | Start singing in under two minutes, no installs, no guest accounts |
| MVP | Karaoke enthusiasts | Fast search, song numbers, readable synced lyrics |
| Later | Restaurants, resorts, KTV venues | Multiple rooms, staff control, public-performance licensing |
| Later | International markets | Localisation, territory-aware catalogue |

### Success measures for the private beta

| Measure | Target |
| --- | --- |
| Time from opening the TV page to first song playing | Median under 2 minutes |
| Guest join success (QR scan to song list) | At least 95% |
| Automatic advance to the next song without host help | At least 99% of transitions |
| Lyric highlight error against media position | Within 100 ms on Tier 1 devices |
| Reservation visible on all devices | Under 1 second at the 95th percentile |

These are proposed targets, not measured results.

## 3. Roles

| Role | How it is obtained | Can do |
| --- | --- | --- |
| Display | The browser that created the session, on the TV or laptop | Play media, report playback, perform host actions with a physical remote |
| Host | Scans the one-time **host** QR shown on the TV | Everything a guest can, plus playback, queue, guest and session control |
| Guest | Scans the **room** QR or types the PIN | Search, reserve, cancel own reservations, favourite |
| Admin | Permanent account listed as an admin | Manage library, rights, media and system settings |

The host and room codes are separate on purpose. If one code served both, the first guest to scan could take over the room.

## 4. Core user flows

### 4.1 Start a session

```mermaid
sequenceDiagram
    actor H as Host
    participant TV as TV browser
    participant S as Kantayo server
    participant P as Host phone
    H->>TV: Open Kantayo and press Start
    TV->>S: Create session
    S-->>TV: Session, player lease, host code, room code
    TV->>TV: Unlock audio using the Start press
    TV-->>H: Show one-time host QR
    H->>P: Scan host QR
    P->>S: Claim host
    S-->>TV: Host connected
    TV-->>H: Switch to room QR and PIN
```

The host may press "Control from this screen" to skip the phone step.

### 4.2 Join and reserve

```mermaid
flowchart TD
    A[Scan room QR] --> C[Enter display name]
    B[Type PIN] --> C
    C --> D{Valid and room open?}
    D -- No --> E[Explain why and offer retry]
    D -- Yes --> F[Song catalogue]
    F --> G[Search or browse]
    G --> H[Tap Reserve]
    H --> I{Allowed by room rules?}
    I -- No --> J[Show the specific rule]
    I -- Yes --> K[Appears in everyone's queue]
    K --> L[Your turn soon notice on phone]
```

### 4.3 Play and advance

```mermaid
flowchart TD
    A[Queue has a song] --> B[Up next card with singer name]
    B --> C[Load media and lyrics]
    C --> D{Loaded?}
    D -- Yes --> E[Play with lyrics]
    D -- No --> F[Retry once]
    F -- Fails --> G[Mark failed and tell the room]
    E --> H[Song ends or host skips]
    G --> I{More songs?}
    H --> I
    I -- Yes --> B
    I -- No --> J[Idle screen with QR and PIN]
```

## 5. Functional requirements

### Landing page
- **FR-LND-1** Explain the product, with Start and Join as the two primary actions.
- **FR-LND-2** Present product features and work from 320 px phones to TV screens.
- **FR-LND-3** Link to terms, privacy and content policy pages.

### Sessions and pairing
- **FR-SES-1** Create a session from a TV or laptop without an account.
- **FR-SES-2** Show a room QR code and 6-digit PIN on the idle screen.
- **FR-SES-3** Guests join with a display name only.
- **FR-SES-4** Claim host with a single-use code shown on the TV.
- **FR-SES-5** Host can rotate the room code, lock joining, rename or remove guests, and end the session.
- **FR-SES-6** Sessions expire after inactivity; codes expire with them.
- **FR-SES-7** Any device recovers its place after a refresh or connection loss.

### Catalogue
- **FR-CAT-1** Search by title, artist or song number, tolerating small typos.
- **FR-CAT-2** Filter by genre and language.
- **FR-CAT-3** Favourites and recently played songs for the current device.
- **FR-CAT-4** Every published song has a unique, permanent song number.

### Queue
- **FR-QUE-1** Shared real-time queue, ordered by the server.
- **FR-QUE-2** Guests reserve and cancel their own reservations.
- **FR-QUE-3** Host reorders, prioritises, removes and skips.
- **FR-QUE-4** Host locks and unlocks reservations.
- **FR-QUE-5** Host configures reservations per guest and whether a song may be queued twice.
- **FR-QUE-6** Repeated taps or retries never create duplicate reservations.
- **FR-QUE-7** Guests see their own reservations and approximate position.

### TV player
- **FR-TV-1** Full-screen landscape playback with automatic advance.
- **FR-TV-2** Show song, artist, singer and the next song.
- **FR-TV-3** Play, pause, restart, skip, volume and mute from the host phone.
- **FR-TV-4** Usable with arrow keys, Enter and Back.
- **FR-TV-5** Recover from failed media without stopping the party.
- **FR-TV-6** Exactly one screen plays audio for a session.

### Lyrics
- **FR-LYR-1** Render current and upcoming lines in sync with media position.
- **FR-LYR-2** Highlight by line, and progressively by word or syllable when timings exist.
- **FR-LYR-3** Countdown before singing and an instrumental-break indicator.
- **FR-LYR-4** Adjustable size, colours and timing offset.
- **FR-LYR-5** Image, video or scenic backgrounds behind native lyrics.
- **FR-LYR-6** Never draw lyrics over media that already contains them.

### Administration
- **FR-ADM-1** Create, edit, publish and archive songs.
- **FR-ADM-2** Upload media and lyrics; validate before publishing.
- **FR-ADM-3** Record the rights basis for each source; block publishing without one.
- **FR-ADM-4** Bulk import from CSV with a preview and an error report.
- **FR-ADM-5** Playback history and popular songs.
- **FR-ADM-6** Monitor active sessions and force-end one.
- **FR-ADM-7** Enable or disable media providers and edit system settings.

### Paid access

Built after the beta. See [monetisation.md](monetisation.md).

- **FR-BIL-1** Hosts can buy a one-year pass with a single payment that never renews automatically.
- **FR-BIL-2** Guests never pay or need an account.
- **FR-BIL-3** Hosts can try Kantayo before paying, without an account.
- **FR-BIL-4** A purchase upgrades the current session without restarting it.
- **FR-BIL-5** Hosts can see their plan, end date and receipts, and are reminded before it ends.
- **FR-BIL-6** Access that ends or is revoked never interrupts a session in progress.
- **FR-BIL-7** Admins can view purchases, and grant or revoke access.

## 6. Non-functional requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Queue operations are correct under concurrent requests |
| NFR-2 | A lost real-time message never leaves a device permanently wrong |
| NFR-3 | Meets WCAG 2.2 AA for phone, host and admin interfaces |
| NFR-4 | Lyrics readable at 3 m on a 40-inch screen |
| NFR-5 | Remote is usable on mid-range Android phones over mobile data |
| NFR-6 | No session depends on memory held by a server process |
| NFR-7 | Runs outside Vercel using a standard Node container |
| NFR-8 | Interface text is externalised, English first, Filipino-ready |

## 7. Out of scope for the MVP

Scoring, microphone pitch detection, voice search, pitch and tempo control, duet mode, singer rotation, lyrics sync editor, custom themes, offline or self-hosted distribution, multi-room management, multi-tenant SaaS and white label. Paid access is excluded from the beta but planned directly after it. Extension points are listed in [system-architecture.md](system-architecture.md#9-extension-points).

Guests' phones do not act as microphones. Singers use their own microphone and speaker setup.

## 8. Open product decisions

Tracked in [development-progress.md](development-progress.md#decisions-awaiting-approval).
