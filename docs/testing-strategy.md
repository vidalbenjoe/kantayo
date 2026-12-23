# Testing Strategy

Status: Approved 2026-12-23.

## 1. Where to spend effort

The riskiest code is queue concurrency, permissions, reconnection and lyric timing. These get the deepest tests. Simple screens get few.

| Level | Tool | Covers |
| --- | --- | --- |
| Unit | Vitest | Lyrics parsing and timing, event reducer, eligibility rules, token signing |
| Component | Vitest with Testing Library | Focus movement, forms, error states |
| Database | Supabase CLI with pgTAP | Commands, constraints, Row Level Security |
| Concurrency | Vitest against local Postgres | Real parallel connections |
| API | Vitest against local Supabase | Contracts, permissions, error codes |
| End to end | Playwright | One TV and several phones as separate browser contexts |
| Accessibility | axe in Playwright, plus manual checks | WCAG 2.2 AA |
| Device | Manual checklist | Real TVs, phones and remotes |
| Load | Script | Many rooms on staging |

`REPEAT=99 pnpm test:api queue` repeats the queue's race tests a hundred times.

pgTAP runs in one connection, so it cannot prove locking works. That is why concurrency has its own level.

## 2. Tests that must always pass

### Concurrency
- 50 parallel reservations produce 50 unique, consecutive positions.
- The same `commandId` sent 10 times in parallel creates one reservation.
- A guest with a limit of 3 sending 10 at once gets exactly 3.
- Two guests reserving the same song with duplicates off: one succeeds.
- "Ended" and "Skip" together advance once.
- Two people claiming the same host code: one succeeds.
- Locking reservations during a burst: nothing is accepted after the lock commits.

### Permissions
- A table-driven test runs every endpoint as anonymous visitor, guest, host, display, removed guest, member of another room, and admin.
- Adding an endpoint without a row in that table fails CI.

### Payments (Phase 14)
- The same webhook delivered 10 times in parallel creates one entitlement.
- A forged signature, wrong amount or wrong currency grants nothing.
- Events arriving out of order end in the correct state.
- Expiry, refund or cancellation during a party does not stop that session.
- All tests use the provider's test mode.

### Recovery
- Dropped, duplicated and reordered events end in the same state as the snapshot.
- A phone offline for 60 seconds is correct within 5 seconds of returning.
- TV refresh mid-song resumes the same song.
- Second TV takeover stops the first.

### Lyrics
- See [lyrics-engine-design.md](lyrics-engine-design.md#8-test-cases).

## 3. End-to-end core scenario

1. TV starts a session.
2. Host claims it.
3. Two guests join, one by QR link and one by PIN.
4. Both reserve songs.
5. The first plays, ends, and the second starts by itself.
6. Host pauses, resumes, reorders and skips.
7. One guest disconnects and returns.
8. Host ends the session and all devices show it.

Uses 10-second test media made for this project. No commercial music in the repository, including fixtures.

Since Phase 2 the TV in these tests is always Chromium, and phones run in both Chromium and WebKit. The tests read the QR codes from the picture on screen, as a phone would.

## 4. Device matrix

| Device | When |
| --- | --- |
| Windows laptop with Chrome over HDMI | Every phase with TV work |
| Samsung TV, 2025 or later | Phases 1, 6, 7, 12 |
| LG TV, 2025 or later | Phases 1, 6, 7, 12 |
| A 2024 TV on Chromium 108 | Phase 1 spike |
| Android TV or Google TV with a browser | Phases 1, 12 |
| Mid-range Android phone, Chrome | Every phase with phone work |
| iPhone, Safari | Every phase with phone work |

Playwright's WebKit is a useful check, not proof that iPhones work. Record results in [development-progress.md](development-progress.md).

## 5. Continuous integration

On every pull request: format, lint, import boundaries, types, unit, database, concurrency, API, build, and the core end-to-end scenario. Target under 10 minutes.

No coverage percentage is enforced. `domain/` code and database commands need a test for each rule and each error code.

## 6. Flaky tests

Fix or remove within two days. Do not add automatic retries to hide them. Wait for conditions, never fixed delays.
