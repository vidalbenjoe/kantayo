# Kantayo

**Kanta tayo, kahit saan.**

Kantayo is a web-based karaoke and videoke platform by StrataLabs Technologies. The TV shows the lyrics, and every phone in the room becomes a songbook and remote.

> **Status:** you can open a room on a TV, join it from phones, search the songbook, reserve songs and sing, with Kantayo's own colour-changing lyrics. The sample songs are invented, with generated videos and music. See [development progress](docs/development-progress.md).

## How it works

1. Open Kantayo on a TV or a laptop connected to one.
2. Guests scan the QR code and enter a name. No account or app needed.
3. Everyone reserves songs from their phone.
4. The TV plays them one after another with synchronised lyrics.

## Stack

Next.js, React, TypeScript, Tailwind CSS, Supabase and Vercel, tested with Vitest and Playwright. Reasons and alternatives are in the [architecture](docs/system-architecture.md#6-technology-evaluation).

## Documentation

| Read this | To learn |
| --- | --- |
| [Product requirements](docs/product-requirements.md) | What we are building and for whom |
| [System architecture](docs/system-architecture.md) | How the parts fit together |
| [Database design](docs/database-design.md) | Tables, commands, access rules |
| [API design](docs/api-design.md) | HTTP contracts |
| [Realtime protocol](docs/realtime-protocol.md) | Live updates and recovery |
| [Media providers](docs/media-provider-design.md) | Playback modes and content licensing |
| [Queue engine](docs/queue-engine.md) | States, rules and advancing |
| [TV player](docs/player.md) | Playing, recovery and limitations |
| [Lyrics engine](docs/lyrics-engine-design.md) | Formats, timing, rendering |
| [UI and UX](docs/ui-ux-guidelines.md) | Visual identity and interaction |
| [Monetisation](docs/monetisation.md) | Plans, payments, paid access |
| [Security](docs/security-model.md) | Identity, pairing, threats |
| [Deployment](docs/deployment-strategy.md) | Environments and costs |
| [Testing](docs/testing-strategy.md) | What is tested and how |
| [Roadmap](docs/development-roadmap.md) | Phases and acceptance criteria |
| [Progress](docs/development-progress.md) | Current state and open decisions |
| [Known limitations](docs/known-limitations.md) | What it does not do |
| [Decisions](docs/decisions/README.md) | Why things are the way they are |

## Development

Contributors and coding agents must read [CLAUDE.md](CLAUDE.md) first.

You need Node 26, [pnpm](https://pnpm.io/installation) and Docker, with Docker running.

```powershell
pnpm install
pnpm db:start
pnpm setup:env
pnpm dev
```

Open <http://localhost:3200>. The first `db:start` downloads several gigabytes and can take ten minutes. `setup:env` writes `.env.local` with local-only keys.

| Command | Does |
| --- | --- |
| `pnpm check` | Formatting, lint, types, unit tests and build |
| `pnpm test:db` | Database tests. Needs `db:start` |
| `pnpm test:api` | Permission, race and rate-limit tests against the last `pnpm build` and `db:start` |
| `pnpm test:e2e` | Browser tests against the last `pnpm build`. First time: `pnpm exec playwright install chromium webkit` |
| `pnpm db:types` | Update the TypeScript types after changing the database |
| `pnpm db:reset` | Rebuild the local database from migrations |
| `pnpm db:stop` | Stop the local database |
| `pnpm tv-check` | [Test a real TV](tools/tv-check/README.md) |

### On a real TV and phones

Run `pnpm build` and `pnpm start`. On the TV, open `http://<this computer's Wi-Fi address>:3200/tv`, then scan the code. Do not use `localhost` on the TV page, because phones cannot reach it.

Internal page: `/dev/components`.

Kantayo uses ports 3200 and 55320 to 55329, so it can run beside other projects.

## Content policy

To let guests search YouTube, put a key for the YouTube Data API v3 in `.env.local` as `YOUTUBE_API_KEY` and restart the app. Restrict the key to that API, and never commit it.

To manage songs in the browser, make yourself an admin with `pnpm admin:add you@example.com` and open `/admin`. See [the admin guide](docs/admin.md).

To put a YouTube karaoke video in the local songbook without it, run `pnpm youtube:add "<link>" "<title>" "<artist>"`.

Kantayo uses only media and lyrics it is authorised to use. Do not add commercial songs, lyrics or ripped video to this repository, including as test data.

## Licence

Proprietary. © StrataLabs Technologies. All rights reserved.
