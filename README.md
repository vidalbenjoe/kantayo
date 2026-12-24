<div align="center">

# Kantayo

**Kanta tayo, kahit saan.**

Videoke night on the TV you already have. Every phone in the room is a songbook and a remote.

[![CI](https://github.com/vidalbenjoe/kantayo/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/vidalbenjoe/kantayo/actions/workflows/ci.yml)
[![Licence: AGPL-3.0](https://img.shields.io/badge/Licence-AGPL--3.0-blue)](LICENSE)
![Node 26](https://img.shields.io/badge/Node-26-339933?logo=nodedotjs&logoColor=white)
![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-3FCF8E?logo=supabase&logoColor=white)

[Getting started](#getting-started) · [Using a TV and phones](#using-a-tv-and-phones) · [Documentation](#documentation) · [Contributing](#contributing) · [Licence](#licence)

<img src="docs/images/landing.png" alt="The Kantayo home page, with a Start karaoke button, a Join a room button, and a drawing of a TV showing lyrics beside a phone showing the queue" width="900">

</div>

## About

Kantayo is a web-based karaoke platform. Open it on a TV, scan the code with a phone, and reserve songs. Guests need no app and no account.

It is under active development and has not been publicly released. The included sample songs are invented, with generated videos and music. See the [progress](docs/development-progress.md) and [known limitations](docs/known-limitations.md).

## Features

- **Join by QR code or PIN.** Guests only enter a name.
- **Shared queue.** Everyone reserves songs from their phone, and all screens update live.
- **Host controls.** Play, pause, skip, reorder, change the volume and set room rules from a phone.
- **Synchronised lyrics.** Colouring by word, syllable or line, from LRC, Enhanced LRC or JSON files.
- **Works on older smart TVs.** The TV page is a separate, lightweight app for Chromium 63 and later.
- **YouTube songs.** Paste a link, or search with your own API key.
- **Admin area.** Manage songs, uploads, lyrics, permissions, reports and settings.

## Screenshots

**The TV's start screen**

<img src="docs/images/tv-start.png" alt="The TV start screen after a session has ended, with a large Start karaoke button and a button to use another address for YouTube songs" width="900">

## Built with

[Next.js](https://nextjs.org), [React](https://react.dev), [TypeScript](https://www.typescriptlang.org), [Tailwind CSS](https://tailwindcss.com) and [Supabase](https://supabase.com). The TV page is plain TypeScript, built with [Vite](https://vite.dev). Tests use [Vitest](https://vitest.dev) and [Playwright](https://playwright.dev).

The reasons are in the [architecture](docs/system-architecture.md#6-technology-evaluation).

## Getting started

### Prerequisites

| Tool | Notes |
| --- | --- |
| [Git](https://git-scm.com/downloads) | |
| [Node.js](https://nodejs.org) 26 | The version is in `.node-version` |
| [pnpm](https://pnpm.io/installation) 12 | The exact version is in `package.json` |
| [Docker](https://docs.docker.com/get-started/get-docker/) | Must be running. It hosts the local database |

You do not need a Supabase account. Everything runs on your computer.

### Installation

1. Clone the repository and install the packages.

   ```bash
   git clone https://github.com/vidalbenjoe/kantayo.git
   cd kantayo
   pnpm install
   ```

2. Start the local database. The first time, this downloads several gigabytes and can take ten minutes. It also creates the tables and adds the sample songs.

   ```bash
   pnpm db:start
   ```

3. Create `.env.local` with keys for the local database.

   ```bash
   pnpm setup:env
   ```

4. Start the app.

   ```bash
   pnpm dev
   ```

5. Open <http://localhost:3200>.

### Try it on one computer

1. Open <http://localhost:3200/tv> and start karaoke. This window is the TV.
2. Open <http://localhost:3200/join> in a private window and enter the PIN shown on the TV. This window is the phone.
3. Reserve a song and play it.

When you finish, stop the app with `Ctrl+C` and the database with `pnpm db:stop`. Your local data is kept.

## Configuration

`pnpm setup:env` fills in everything the app needs. It never overwrites an existing `.env.local`.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` | Address of the app |
| `NEXT_PUBLIC_SUPABASE_URL` | Address browsers use to reach Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase key that is safe in browsers |
| `SUPABASE_URL` | Address the server uses to reach Supabase |
| `SUPABASE_SECRET_KEY` | Server only. Never expose it |
| `PAIRING_TOKEN_SECRET` | Server only. A random secret |
| `YOUTUBE_API_KEY` | Optional. Enables YouTube search and playlist import |

### YouTube search

1. Create a key for the YouTube Data API v3 in the [Google Cloud console](https://console.cloud.google.com/apis/library/youtube.googleapis.com), and restrict it to that API.
2. Add it to `.env.local` as `YOUTUBE_API_KEY`.
3. Restart the app.

Without a key, you can still add a video to the local songbook:

```bash
pnpm youtube:add "<link>" "<title>" "<artist>"
```

### Admin area

```bash
pnpm admin:add you@example.com
```

Choose a password, then sign in at <http://localhost:3200/admin>. The first sign-in asks you to set up an authenticator app. See the [admin guide](docs/admin.md).

## Using a TV and phones

Connect the TV, the phones and your computer to the same Wi-Fi.

1. Build and start the app.

   ```bash
   pnpm build
   pnpm start
   ```

2. On the TV's browser, open `http://<your computer's Wi-Fi address>:3200/tv`. To find the address, run `ipconfig` on Windows, `ipconfig getifaddr en0` on macOS or `hostname -I` on Linux.
3. Start karaoke, then scan the code with a phone.

Do not open the TV page as `localhost`, because phones cannot reach that address. To find out what a TV's browser can do, use the [TV check](tools/tv-check/README.md).

## Commands

| Command | Does |
| --- | --- |
| `pnpm dev` | Runs the app and rebuilds the TV page when it changes |
| `pnpm build` | Builds the TV page and the app |
| `pnpm start` | Runs the last build on port 3200 |
| `pnpm check` | Checks formatting, lint and types, then runs unit tests and the build |
| `pnpm format` | Fixes formatting |
| `pnpm db:start`, `pnpm db:stop` | Starts or stops the local database |
| `pnpm db:reset` | **Deletes all local data**, then rebuilds the database with the sample songs |
| `pnpm db:types` | Updates the TypeScript types after a database change |

### Tests

| Command | Tests | Needs |
| --- | --- | --- |
| `pnpm test` | Units | Nothing |
| `pnpm test:db` | Database | `pnpm db:start` |
| `pnpm test:api` | Permissions, races and rate limits | `pnpm db:start` and `pnpm build` |
| `pnpm test:e2e` | Complete evenings in real browsers | `pnpm db:start` and `pnpm build` |

Before the first `test:e2e`, install the browsers:

```bash
pnpm exec playwright install chromium webkit
```

## Project structure

```text
src/
  app/        Pages and API routes (Next.js)
  features/   Sessions, queue, catalogue, playback, lyrics, media, admin
  server/     Server-only code: environment, Supabase, API helpers
  shared/     Contracts, interface components and browser helpers
  tv/         The TV page. Built into public/tv, which is never edited
supabase/     Migrations, sample data and database tests
tests/        API, architecture and browser tests
scripts/      Setup and development scripts
docs/         Design documents and decisions
```

## Troubleshooting

| Problem | Try |
| --- | --- |
| `Local Supabase is not running` | Start Docker, then run `pnpm db:start` |
| The database cannot start because a port is in use | Free ports 55320 to 55329. The app itself uses 3200, and browser tests use 3201 |
| A phone or TV cannot open the app | Check that it is on the same Wi-Fi, and allow Node.js through your firewall on private networks |
| Many YouTube songs do not play on the TV | YouTube refuses them at a bare number address. Choose **Use the other address** on the TV's start screen |
| `pnpm install` prints a peer warning about ESLint 10 | Expected. Linting works |

## Documentation

| Read this | To learn |
| --- | --- |
| [Product requirements](docs/product-requirements.md) | What we are building and for whom |
| [System architecture](docs/system-architecture.md) | How the parts fit together |
| [Decisions](docs/decisions/README.md) | Why things are the way they are |
| [Roadmap](docs/development-roadmap.md) and [progress](docs/development-progress.md) | What is planned and what is done |
| [Known limitations](docs/known-limitations.md) | What it does not do |

<details>
<summary>All design documents</summary>

| Read this | To learn |
| --- | --- |
| [Database design](docs/database-design.md) | Tables, commands, access rules |
| [API design](docs/api-design.md) | HTTP contracts |
| [Realtime protocol](docs/realtime-protocol.md) | Live updates and recovery |
| [Queue engine](docs/queue-engine.md) | States, rules and advancing |
| [TV player](docs/player.md) | Playing, recovery and limitations |
| [Lyrics engine](docs/lyrics-engine-design.md) | Formats, timing, rendering |
| [Media providers](docs/media-provider-design.md) | Playback modes and content licensing |
| [Admin](docs/admin.md) | Songs, reports, rooms and settings |
| [UI and UX](docs/ui-ux-guidelines.md) | Visual identity and interaction |
| [Security](docs/security-model.md) | Identity, pairing, threats |
| [Testing](docs/testing-strategy.md) | What is tested and how |
| [Deployment](docs/deployment-strategy.md) | Environments and costs |
| [Monetisation](docs/monetisation.md) | Plans, payments, paid access |

</details>

## Contributing

Bug reports and ideas are welcome. Please [open an issue](https://github.com/vidalbenjoe/kantayo/issues). For a bug, include the steps to repeat it, and the browser or TV model.

**Code contributions are not open yet.** They will open once there is a contributor agreement, so please do not send pull requests for now. You are free to fork Kantayo and change it under its [licence](#licence).

If you work on the code, read [CLAUDE.md](CLAUDE.md) first. It holds the architecture, security and content rules, for people and coding agents alike. Run `pnpm check` and the [tests](#tests) for the area you changed.

### Content policy

Kantayo uses only media and lyrics it is authorised to use. Do not add commercial songs, lyrics or ripped video to this repository, including as test data.

## Licence

Copyright © 2026 StrataLabs Technologies.

Kantayo is free software under the [GNU Affero General Public License, version 3](LICENSE) (`AGPL-3.0-only`). You may use, change and share it, including commercially. If you distribute it, or let people use a changed version over a network, you must offer them its source code under the same licence.
