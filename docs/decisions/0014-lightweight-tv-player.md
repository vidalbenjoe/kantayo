# ADR-0014: A separate lightweight TV player

Status: Accepted by the owner on 2026-12-23 (D15); playback and lyrics proven on a real TV, live updates still to confirm

## Context
The owner's own TV, a 2019-generation Samsung, runs Chromium 63. It plays media and animates lyrics well, but it cannot run Next.js 16 or Tailwind 4 ([ADR-0009](0009-tv-browser-support.md)). Many target homes are likely to have similar sets.

## Decision
- The TV screens are a small separate page in the same repository and deployment, served from `/tv`.
- It is built with Vite for Chromium 63, using plain CSS and TypeScript, without React, Next.js or Tailwind.
- It shares the API, event contracts, design token values and pure `domain/` code with the main app. It never copies them.
- Phones, host, admin and landing pages stay on Next.js.
- Every action works by pointing and clicking as well as with arrow keys.
- If live updates are unavailable, it polls.
- Browsers older than Chromium 63 see `unsupported.html`.

## Evidence so far
A proof, since replaced by the real player, was run on Chromium 64.0.3240, the next build after the TV's 63.0.3239:

- the Supabase client connected and received pause and play live, with a median delay of 31 ms on one computer;
- polling took over when Realtime was stopped;
- lyrics drew 1,438 frames with 1 slow frame;
- the player is about 330 KB before compression.

On the owner's TV (Chromium 63), 2026-12-23, three plays in one visit:

- the player loaded, played MP3, and drew 4,321 lyric frames with 6 slow ones;
- the owner reported that it works;
- phone commands arrived by **polling**. The live connection timed out before reaching Supabase, because Windows Firewall blocked Docker's port on the private network. This was the test setup, not the TV. The proof server now carries the live connection itself.

Still to confirm on the TV: a live connection, and secure (`https` and `wss`) connections to the real services, because old TVs can lack newer security certificates.

## Consequences
- Should cover Samsung from about 2019 and LG from about 2020 (Chromium 68). LG has not been tested.
- TV styles are maintained separately, and newer CSS such as flex `gap`, `inset` and `clamp()` is unavailable there.
- Built in Phase 2 as `src/tv`, reusing the focus logic in `spatial-nav.ts`. The earlier React TV components were removed.
- The build fails if the TV page contains syntax or font formats that Chromium 63 cannot read, and a test rejects newer CSS.

## Alternatives
- **HDMI only for older TVs:** less work, but an extra step for many homes.
- **Older Next.js and Tailwind for everything:** holds back the phone app to suit TVs.
- **Native TV apps:** still possible later, and this player could be packaged as one.

## Revisit when
The proof fails on the real TV, or few beta households use older sets.
