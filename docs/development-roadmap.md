# Development Roadmap

Status: Approved 2026-12-23.

## Rules

- One phase at a time. **Stop after each phase and wait for explicit approval.**
- Every phase ends in something that can be demonstrated.
- Changing a phase's scope requires approval and an update here.

### Checklist for every phase

Each phase adds its own items to these.

- [ ] Acceptance criteria demonstrated
- [ ] Required tests written and passing in CI
- [ ] Permission table covers any new endpoint
- [ ] Documentation matches what was built
- [ ] [development-progress.md](development-progress.md) and [known-limitations.md](known-limitations.md) updated
- [ ] No unrelated changes
- [ ] Approval received before the next phase

## Overview

```mermaid
flowchart LR
    P1[1 Foundation] --> P2[2 Sessions]
    P2 --> P3[3 Realtime]
    P1 --> P4[4 Catalogue]
    P3 --> P5[5 Queue]
    P4 --> P5
    P5 --> P6[6 TV player]
    P6 --> P7[7 Lyrics]
    P6 --> P8[8 Host and guest polish]
    P7 --> P9[9 Admin library]
    P9 --> P11[11 Admin insight]
    P8 --> P12[12 Hardening]
    P11 --> P12
    P12 --> P13[13 Private beta]
    P13 --> P14[14 Paid plans]
    P14 --> P15[15 Public launch]
```

| Milestone | After | Meaning |
| --- | --- | --- |
| M1 Playable party | Phase 6 | Phones reserve, TV plays videos one after another |
| M2 Real Kantayo | Phase 7 | Native synchronised lyrics |
| M3 Operable | Phase 11 | Staff can run it without a developer |
| M4 Private beta | Phase 13 | Real households, free of charge |
| M5 On sale | Phase 15 | Passes and plans available to the public |

Alongside Phases 1 to 9, StrataLabs pursues content licensing. It has the longest and least predictable lead time. Licensors must be told that Kantayo is a paid service. Apply to payment providers around Phase 11, since verification takes time.

---

## Phase 0: Planning and architecture

- **Objective:** agree what to build and how.
- **Dependencies:** none.
- **In scope:** documentation in this repository.
- **Out of scope:** application code, frameworks, deployment.
- **Tasks:** inspect workspace, verify technologies, research licensing, write documents.
- **Deliverables:** `CLAUDE.md`, `README.md`, `docs/`.
- **Acceptance criteria:** owner approves the architecture and answers the blocking questions.
- **Testing:** links, diagrams and cross-references checked.
- **Completion checklist:** [x] Decisions recorded [x] ADRs moved to Accepted [ ] Phase 1 approved

## Phase 1: Foundation and TV compatibility

- **Objective:** a tested, empty application and a proven answer on TV support.
- **Dependencies:** Phase 0 approval; pnpm installed; access to at least one real smart TV.
- **In scope:** Next.js scaffold, strict TypeScript, linting with import boundaries, Tailwind, design tokens and fonts, base components, environment validation, local Supabase, CI, TV spike.
- **Out of scope:** product features, production deployment.
- **Tasks:**
  1. Initialise Git, pin Node, pnpm and package versions.
  2. Scaffold the app and folder boundaries.
  3. Build tokens, button, input, card, sheet, and a focusable TV button.
  4. Configure Vitest, Playwright, database tests and CI.
  5. Spike page: arrow keys, audio unlock, MP3 and MP4 playback, WebSocket, `clip-path` sweep, wake lock, storage after refresh.
  6. Run the spike on the device matrix, including Chromium 108.
- **Deliverables:** running app, component page, CI, device report, updated ADR-0009.
- **Acceptance criteria:** a clean clone runs using only the README; CI passes; an illegal cross-feature import fails lint; each spike device has a recorded result.
- **Testing:** token contrast test, component focus tests, smoke test.
- **Completion checklist:** [ ] TV player proof passes on a real TV [x] Spike code removed or marked [x] README steps verified [x] CI passes on GitHub

## Phase 2: Sessions, pairing and roles

- **Objective:** people can safely enter a room.
- **Dependencies:** Phase 1.
- **In scope:** the build and first screens of the lightweight TV player ([ADR-0014](decisions/0014-lightweight-tv-player.md)); anonymous sign-in, create, QR and PIN, join, host claim, names, room rules and locks, rotate, remove, leave, end, expiry, rate limits.
- **Out of scope:** live updates, songs.
- **Tasks:** session migrations and commands, with all room limits read in one place so paid plans can be added later; token signing; route handlers; start, pairing, idle and join screens; expiry job.
- **Deliverables:** FR-SES-1 to FR-SES-6, permission test table.
- **Acceptance criteria:** a phone joins by QR and by PIN; a room code cannot grant host; a host code works once; codes fail after rotation and after the session ends; the sixth wrong PIN in 10 minutes is refused.
- **Testing:** simultaneous host claims, token tampering, every role on every endpoint, PIN collisions.
- **Completion checklist:** [ ] No tokens or PINs in logs [ ] Direct database access returns nothing

## Phase 3: Realtime state and recovery

- **Objective:** every device shows the same truth and recovers by itself.
- **Dependencies:** Phase 2.
- **In scope:** snapshot, private channel and policy, revisions, client store, heartbeat, polling fallback, connection indicator, channel epoch.
- **Out of scope:** queue and playback content.
- **Tasks:** `realtime.messages` policy; broadcasts from Phase 2 commands; pure event reducer; subscribe-and-recover hook; heartbeat.
- **Deliverables:** FR-SES-7, live member list and rules.
- **Acceptance criteria:** joins appear on other devices within 1 second at the 95th percentile on staging or locally; a deliberately dropped event is corrected; a removed guest receives nothing further; a non-member cannot subscribe.
- **Testing:** reducer property tests, offline and return, policy tests.
- **Completion checklist:** [ ] Polling fallback demonstrated [ ] Message count per action measured

## Phase 4: Catalogue and search

- **Objective:** guests find a song in seconds.
- **Dependencies:** Phase 1. May run before Phase 3 if useful.
- **In scope:** songs, genres, sources, rights tables; seed data; search, filters, paging; song list and details.
- **Out of scope:** reserving, admin screens, favourites.
- **Tasks:** migrations; accent-stripped search; song-number lookup; catalogue API with caching; phone browse interface.
- **Deliverables:** FR-CAT-1, FR-CAT-2, FR-CAT-4.
- **Acceptance criteria:** with 10,000 generated songs the search query takes under 100 ms locally at the 95th percentile; "nino" finds "Niño"; a one-letter typo in a normal title still finds it; unpublished or rights-expired songs never appear.
- **Testing:** relevance fixtures, query plan check, paging without gaps or repeats.
- **Completion checklist:** [ ] Seed contains only cleared or synthetic content

## Phase 5: Queue and reservations

- **Objective:** a fair, correct shared queue.
- **Dependencies:** Phases 3 and 4.
- **In scope:** reserve, cancel, move, play next, reservation lock, limits, duplicate rule, my reservations, queue screen, TV queue list.
- **Out of scope:** playing songs.
- **Added on the owner's request:** advancing, skipping, failure handling and playback history on the server, brought forward from Phase 6.
- **Tasks:** queue migration and commands; broadcasts; reserve interaction with safe retry; host queue controls.
- **Deliverables:** FR-QUE-1 to FR-QUE-7, except skip.
- **Acceptance criteria:** every concurrency test in the [testing strategy](testing-strategy.md#concurrency) that involves reservations passes 100 consecutive runs; each refusal gives a specific reason; order matches on all devices.
- **Testing:** concurrency suite, ownership checks, retry after timeout.
- **Completion checklist:** [ ] Reordering works without dragging [ ] Queue of 100 remains usable

## Phase 6: TV player and automatic advance

- **Objective:** a complete party using video files. **Milestone M1.**
- **Dependencies:** Phase 5.
- **In scope:** provider and engine contracts, storage provider, file video engine, player lease, advance, host controls, up-next, idle, arrow-key navigation, failure recovery.
- **Added on the owner's request:** a YouTube engine, built but switched off.
- **Out of scope:** native lyrics.
- **Tasks:** playback control and reports, building on the queue engine from Phase 5; signed URLs; engine; TV state machine; control screen on phones; refresh recovery.
- **Deliverables:** FR-TV-1 to FR-TV-6, FR-QUE-3 skip.
- **Acceptance criteria:** ten test songs play in a row untouched; "ended" plus Skip advances once; TV refresh resumes; pause from a phone takes effect within 1 second at the 95th percentile; a broken file does not stop the party; a second TV never leaves two playing.
- **Testing:** core end-to-end scenario, engine contract tests, real TV session of 30 minutes.
- **Completion checklist:** [ ] M1 demonstrated on a real TV [ ] Autoplay-blocked path tested

## Phase 7: Native lyrics engine

- **Objective:** true videoke lyrics. **Milestone M2.**
- **Dependencies:** Phase 6.
- **In scope:** LRC, Enhanced LRC and JSON parsers; timing; native audio engine; renderer; countdown; interlude; image and video backgrounds; settings and device offset.
- **Out of scope:** sync editor, duet, pitch.
- **Tasks:** document schema; parsers; `locate`; smoothing; renderer; settings; click-track test song; preload next.
- **Deliverables:** FR-LYR-1 to FR-LYR-6.
- **Acceptance criteria:** measured highlight error within 100 ms on Tier 1; correct immediately after seek, pause and buffering; line-only files never fake word sweeps; performance targets met or the fallback adopted; lyrics readable at 3 m.
- **Testing:** parser fixtures, boundary and property tests, visual snapshots, recorded timing measurement.
- **Completion checklist:** [ ] Tested on a real TV [ ] Bluetooth delay corrected by offset. Preloading the next song was not built, see [media design](media-provider-design.md#3-storage-delivery)

## Phase 8: Host and guest polish

- **Objective:** a first-time user needs no explanation.
- **Dependencies:** Phase 6.
- **In scope:** favourites, recently played, your-turn notices, host guest-management and settings screens, full empty, loading and error states, landing page.
- **Out of scope:** admin.
- **Tasks:** favourites and recents; notices; host dashboard; landing page; copy review; usability sessions.
- **Deliverables:** FR-CAT-3, FR-LND-1 to FR-LND-3, FR-SES-5 interface.
- **Acceptance criteria:** at least four of five non-technical testers host, join and reserve without help; no serious accessibility violations; all states in the UX guide exist.
- **Testing:** axe, screen reader check, iPhone and Android checks, five usability sessions.
- **Completion checklist:** [ ] Usability findings recorded, with the [test script](usability-test.md) [ ] Text externalised, postponed until a translation is wanted

## Phase 9: Admin library

- **Objective:** staff manage songs without a developer.
- **Dependencies:** Phase 7.
- **In scope:** admin login with multi-factor, songs, sources, uploads, lyrics upload with preview, rights records, publishing gate, CSV import, audit log.
- **Out of scope:** analytics, sync editor.
- **Tasks:** admin roles; library screens; direct uploads and verification; lyrics preview using the real engine; dry-run import.
- **Deliverables:** FR-ADM-1 to FR-ADM-4.
- **Acceptance criteria:** a staff member adds and publishes a native song without help; publishing without current rights fails in the database, not only in the interface; a 500-row CSV reports every error before any write; importing twice creates no duplicates.
- **Testing:** permission suite, disguised file types, interrupted uploads, import edge cases.
- **Completion checklist:** [ ] Every admin change audited [ ] Lyrics warnings understandable

## Phase 10: Removed

YouTube songs for the free beta. The owner removed them on 2026-12-23, had the player built in Phase 6 and left off, and on 2026-12-24 asked for songs that can be searched and reserved ([ADR-0016](decisions/0016-youtube-in-free-beta.md)).

- **In scope:** chosen videos in the songbook, pasted links, searching YouTube, the owner's `pnpm youtube:add`.
- **Out of scope:** downloading or changing videos, drawing over them.
- **Before Phase 14:** switch YouTube off or make it free for everyone.

## Phase 11: Admin insight and configuration

- **Objective:** staff can see and control the live service. **Milestone M3.**
- **Dependencies:** Phase 9.
- **In scope:** playback history, popular songs, active sessions, force end, system settings, provider configuration, retention jobs.
- **Out of scope:** billing, multi-tenant reporting.
- **Tasks:** reports with date ranges; session monitor; settings; cleanup jobs; usage export for licensors.
- **Deliverables:** FR-ADM-5 to FR-ADM-7.
- **Acceptance criteria:** totals match source rows; force end reaches devices; cleanup removes only what retention rules allow; the monitor exposes no PINs or guest names.
- **Testing:** report correctness, retention at time boundaries, permissions.
- **Completion checklist:** [ ] Export reviewed against a licensor's needs, if known. Not done: no licensor is known yet

## Phase 12: Hardening

- **Objective:** evidence that it is ready for strangers.
- **Dependencies:** Phases 8 and 11.
- **In scope:** staging and production setup, monitoring, security review, load test, full device matrix, backup restore, privacy and terms pages.
- **Out of scope:** new features.
- **Tasks:** security checklist; Content Security Policy; load script; alerts; restore drill; fix findings.
- **Deliverables:** test reports, runbook, configured environments.
- **Acceptance criteria:** the [security checklist](security-model.md#9-checks-before-release) passes; 30 rooms of 16 devices for one hour with no incorrect queue; a three-hour TV session without a crash or steady memory growth; a restore completes; no open critical or high issue.
- **Testing:** load, soak, failure injection, accessibility audit.
- **Completion checklist:** [ ] Spend limits set [ ] Runbook tried by someone else

## Phase 13: Private beta

- **Objective:** learn from real households. **Milestone M4.**
- **Dependencies:** Phase 12; cleared catalogue of 20 to 30 songs; legal review of terms and privacy.
- **In scope:** production release, 5 to 10 invited households, feedback, fixes.
- **Out of scope:** public launch, payments, venues.
- **Tasks:** deploy after approval; onboard; watch measures; interview hosts, including what they would pay and how; prioritise.
- **Deliverables:** beta report and a recommendation for launch.
- **Acceptance criteria:** success measures in the [requirements](product-requirements.md#success-measures-for-the-private-beta) reported honestly; at least 10 complete sessions; no privacy or security incident.
- **Testing:** smoke test after each release.
- **Completion checklist:** [ ] Rights record for every beta song [ ] Launch decision made by the owner

## Phase 14: Accounts and the one-year pass

- **Objective:** a host can buy access and use it within a minute.
- **Dependencies:** Phase 13; approved offers and prices; verified payment provider; provider ADR.
- **In scope:** a rule in the database that keeps YouTube out of paid sessions; account conversion and sign-in, plans, entitlements, limits, checkout, webhooks, one-year pass, account page, receipts, refunds, admin grants, reconciliation.
- **Out of scope:** venue plans, resellers, app stores, foreign tax handling, subscriptions, other passes, downloadable copies.
- **Tasks:** provider ADR; migrations; adapter and webhook; limits on sessions; purchase flow on the phone; support screens; reminder before a pass ends.
- **Deliverables:** FR-BIL-1 to FR-BIL-7.
- **Acceptance criteria:** a test purchase upgrades a running session within 10 seconds of the provider's confirmation; repeated, forged or altered webhooks grant nothing extra; a pass ends on time but never mid-session; buying again early adds 12 months to the end date; guests are never asked to pay.
- **Testing:** payment tests in the [testing strategy](testing-strategy.md#payments-phase-14), permissions, every method in test mode.
- **Completion checklist:** [ ] No card data stored or logged [ ] Reconciliation matches the provider [ ] Real purchase and refund made by the owner

## Phase 15: Public launch

- **Objective:** sell Kantayo safely to the public.
- **Dependencies:** Phase 14; licences covering paid use; approved terms, privacy, refund and tax arrangements.
- **In scope:** pricing page, public release, support process, launch monitoring.
- **Out of scope:** venues, international sales, new features.
- **Tasks:** pricing and legal pages; the [first-sale checklist](deployment-strategy.md#8-before-the-first-sale); load test at the expected launch size; support guide.
- **Deliverables:** FR-BIL-1 available to the public; launch report.
- **Acceptance criteria:** every checklist item is signed off; every published song has rights covering paid use; support can resolve a payment problem using only the admin tools.
- **Testing:** full regression, load test, purchase smoke test after release.
- **Completion checklist:** [ ] Owner approves launch in writing [ ] Rollback rehearsed

---

## Later

Not scheduled: sync editor, singer rotation, duet, scoring, pitch and tempo, venue product with staff accounts and performance licensing, native TV apps, self-hosted edition.
