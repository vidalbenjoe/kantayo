# Kantayo: Project Instructions

Web karaoke platform by StrataLabs Technologies. A TV plays; phones reserve songs and control it.

## Start every session

1. Read `docs/development-progress.md` for the current phase and open decisions.
2. Read that phase in `docs/development-roadmap.md`.
3. Read the design documents for the area you will touch, listed below.
4. Look at the existing code before proposing changes.

| Area | Read |
| --- | --- |
| Anything structural | `docs/system-architecture.md`, `docs/decisions/` |
| Tables, SQL, permissions | `docs/database-design.md`, `docs/security-model.md` |
| Endpoints | `docs/api-design.md` |
| Live updates | `docs/realtime-protocol.md` |
| Queue, skipping, advancing | `docs/queue-engine.md` |
| TV player, media, uploads | `docs/player.md`, `docs/media-provider-design.md` |
| Lyrics | `docs/lyrics-engine-design.md` |
| Plans, payments, limits | `docs/monetisation.md` |
| Any interface | `docs/ui-ux-guidelines.md` |

## Phase discipline

- Work only on the approved phase. **Never start the next phase without the owner's explicit approval.**
- Do not build features listed as out of scope or future, even partially.
- Make no unrelated changes. Note them in your report instead.
- If a document and a request conflict, or a design proves wrong, stop and ask. Do not quietly deviate.
- Changing an accepted decision needs a new ADR and approval.

## Architecture rules

1. Postgres is authoritative for sessions, queue and permissions. All session changes go through `cmd_*` functions that lock the session row first.
2. Commands go over HTTP; Realtime only delivers state. Browsers never broadcast.
3. Every session command has a `commandId`. Advance also has `expectedPlaybackId`.
4. Never depend on a real-time message arriving. Revisions and snapshots must recover.
5. Lyrics follow the media element's position. Never a separate timer.
6. YouTube is on only while Kantayo is free (`youtube_enabled`). Never put it behind payment or limits, and never draw anything over its player (ADR-0016, `docs/player.md`).
7. Never draw lyrics over media that already contains them.
8. No session state in server memory. No Vercel-only services in application code.
9. Features import each other only through `index.ts` (safe for browsers) or `index.server.ts` (server only). Lint enforces the boundaries. `domain/` has no React or I/O.
10. Prefer the simplest thing that meets the requirement. No speculative abstractions.

## Paid access rules

- Hosts pay; guests never do. Never interrupt a session in progress for payment.
- Decide access from `entitlements`, never from a provider's status or a browser redirect.
- Do not build billing before Phase 14. Never handle card details.

## Security rules

- Identity comes only from the verified token, never from request bodies.
- `SUPABASE_SECRET_KEY` is used in one server module only.
- Enable Row Level Security on every new table and grant browsers nothing by default.
- Every new endpoint gets a row in the permission test table.
- Never log PINs, tokens, signed URLs or display names. Never commit secrets.

## Content rules

- No commercial songs, lyrics or ripped media anywhere, including tests and seeds. Use synthetic or cleared material.
- A source cannot be published without a rights record.

## Quality

- TypeScript strict. No `any` without a comment explaining why.
- Validate all external input with the schemas in `src/shared/contracts`.
- Interfaces must work with touch, keyboard and, on TV, arrow keys.
- TV screens are a separate lightweight page for Chromium 63: no React, Next.js or Tailwind, and nothing newer than that engine (ADR-0014). They must work by pointing as well as with arrow keys.
- Run the relevant tests before reporting completion, and report failures honestly.
- Check current official documentation before using a library feature; do not rely on memory.

## Commands

Setup is in `README.md`. App: port 3200. Local Supabase: port 55321.

- `pnpm check` before reporting completion: format, lint, types, unit tests, build.
- After any SQL change: `pnpm db:reset`, `pnpm db:types`, `pnpm test:db`.
- `pnpm build`, then `pnpm test:api` after any server change and `pnpm test:e2e` after any interface change.
- The TV page lives in `src/tv` and is built into `public/tv`. Never edit `public/tv`.
- `pnpm format` fixes formatting.

`AGENTS.md` is written by Next.js. Follow it: read the guides in `node_modules/next/dist/docs/` before using a Next.js feature.

## End every session

1. Run lint, types and relevant tests.
2. Update `docs/development-progress.md`.
3. Update `docs/known-limitations.md` and any design document that changed.
4. Report what was done, what was not, and how it was verified.
5. If the phase is complete, stop and request approval.

Commit, push and deploy only when asked.
