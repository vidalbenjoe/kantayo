# ADR-0009: Chromium 111 baseline, HDMI recommended

Status: Superseded in part by [ADR-0014](0014-lightweight-tv-player.md), which lowers the TV baseline to Chromium 63 · 2026-12-23

## Context
Next.js 16 and Tailwind CSS 4 both target Chrome 111 or later. Published engines for Samsung and LG are Chromium 108 for 2024 models and 94 for 2023. Many homes have older TVs.

## Decision
- Fully support a computer connected by HDMI.
- Support TV browsers on Chromium 111 or later.
- Test Chromium 108 in Phase 1 with lowered output and simple CSS. Support it only if that is inexpensive.
- Show older TVs a clear page recommending HDMI. That page must be plain HTML and CSS so it works where the app does not.

## Phase 1 findings
The app and the TV check ran on real Chromium builds on a computer. This tests the engine, not a TV's speed, remote or media hardware.

| Engine | App | Media and lyric fill |
| --- | --- | --- |
| 94 (2023 TVs) | Works, but **all styling is lost**, because cascade layers are missing | Fine |
| 108 (2024 TVs) | Works and looks the same | Fine |
| 111 | Works | Fine |
| 159 (current Chrome) | Works | Fine, including MP4 |

- Chromium 108 needs no extra work while colours stay in hex, so the build targets it.
- Browsers without cascade layers (before 99) go to `public/unsupported.html`. Compiling layers away might rescue 2023 TVs, but that has not been tried.
- The older test builds do not include H.264, so MP4 could not be checked on them. TVs normally support it.

### Real TV result
The owner's Samsung TV (Tizen 5.0, 2019 generation) runs Chromium 63.

- **The TV itself is good enough:** MP3, MP4 and WebM play and seek, a second song starts without a new press, WebSocket works, and the lyric fill ran at 61 fps.
- **The app cannot run on it.** Next.js and Tailwind need features many years newer. Such a TV should be sent to `unsupported.html`; this has not been checked on the TV.
- Position updates arrive about 10 times a second, with gaps up to 298 ms, so lyric smoothing is required.
- The remote behaved as a mouse pointer and no arrow keys reached the page.

This makes the "separate lightweight TV app" alternative the recommended direction: a small player page in the same repository and deployment, built for Chromium 63 with plain CSS and without Next.js or Tailwind on that page. It uses the same API, event contracts and lyrics code. Whether the Supabase realtime client runs on Chromium 63 must be proven first; polling is the fallback.

## Consequences
- Many smart TVs will not work directly at first. Marketing must say so.
- TV styling avoids newer colour functions and heavy effects.

## Alternatives
- **Older Next.js and Tailwind:** widens support somewhat but starts the project on ageing versions.
- **Separate lightweight TV app:** the best browser reach, at the cost of a second build. The likely choice if Phase 1 shows strong need.
- **Native Tizen, webOS and Android TV apps:** best experience, but several products to maintain.
- **Casting from a phone:** depends on device ecosystems and complicates control.

## Revisit when
Phase 1 results are in, or beta households mostly own unsupported TVs.
