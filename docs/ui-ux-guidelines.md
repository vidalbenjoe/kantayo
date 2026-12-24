# UI and UX Guidelines

Status: Approved 2026-12-23. The visual direction is approved, to be refined on a real TV.

## 1. Direction: Gabi ng Kantahan

A warm Filipino street party at night, not a neon nightclub. Deep blue evening, capiz-shell window light, mango yellow and gumamela red.

**Signature motif:** the capiz window grid. Song cards, the idle screen and loading states are built from softly lit square panes. A pane lights up when a song is reserved.

Avoid purple-to-blue gradients, glass blur, glowing neon text, and stock microphone imagery.

**Voice:** friendly and brief, in English with natural Filipino touches. "Ikaw na!" when it is your turn. Never blame the user.

## 2. Colour

| Token | Hex | Use |
| --- | --- | --- |
| `gabi` | `#0B1220` | Background |
| `gabi-surface` | `#141E30` | Cards |
| `gabi-raised` | `#1E2B42` | Raised and selected surfaces |
| `kapis` | `#F6EFE0` | Main text, unsung lyrics |
| `ulap` | `#A9B4C6` | Secondary text |
| `mangga` | `#FFB627` | Primary action, focus |
| `gumamela` | `#FF6070` | Sung lyrics, destructive actions |
| `dagat` | `#3DD1C0` | Success, connected |

Calculated contrast ratios:

| Text | On `gabi` | On `gabi-surface` | On `gabi-raised` |
| --- | --- | --- | --- |
| `kapis` | 16.35 | 14.58 | 12.40 |
| `ulap` | 8.94 | 7.97 | 6.78 |
| `mangga` | 10.67 | 9.52 | 8.09 |
| `gumamela` | 6.38 | 5.69 | 4.84 |
| `dagat` | 9.88 | 8.81 | 7.49 |

All pass WCAG AA for normal text. Text on `mangga` or `gumamela` buttons is always `gabi`.

**Sung lyrics are `gumamela`, not `mangga`.** Yellow against cream is only 1.53:1 and cannot be told apart across a room. Red against cream is 2.56:1, still below 3:1, so colour is never the only cue: a small marker travels along the line with the fill.

Dark is the only theme in the MVP.

## 3. Typography

| Role | Typeface | Reason |
| --- | --- | --- |
| Display | Bricolage Grotesque, bold | Hand-painted sign character without imitation |
| Interface and lyrics | Atkinson Hyperlegible Next | Designed for legibility; clear letter shapes at distance |

Confirm licences, then self-host. Both must render `ñ`, `Ñ`, `₱` and curly quotes.

| Use | Phone | TV, at 1920 px wide |
| --- | --- | --- |
| Body | 16 px | 32 px minimum |
| Title | 24 px | 56 px |
| Lyrics | Not applicable | 88 px default; 72 to 112 px |
| PIN | 32 px | 120 px |

TV sizes scale with viewport width so they hold at 720p and 4K.

## 4. Space, shape and motion

- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64 px.
- Radius: 6 px on panes and controls, 16 px on sheets. Nothing is fully rounded except avatars.
- TV safe area: 5% on every edge.
- Motion: 150 ms for feedback, 300 ms for transitions. Honour reduced-motion settings; lyric highlighting still runs because it conveys information.

## 5. Phone remote

```text
┌────────────────────────┐
│ Pasko 2026    ● Online │
│ ┌────────────────────┐ │
│ │ Now: Song title    │ │
│ │ Kuya Jun   ▬▬▬▭▭▭  │ │
│ └────────────────────┘ │
│ [ Search or number   ] │
│ Genre ▾  Language ▾    │
│ ┌────────────────────┐ │
│ │ 10023  Song title  │ │
│ │ Artist   [Reserve] │ │
│ └────────────────────┘ │
├────────────────────────┤
│ Songs Queue Mine Room  │
└────────────────────────┘
```

- Tabs at the bottom: Songs, Queue, Mine and Room (people and host controls).
- A notice above the tabs calls the next singer, whichever tab is open. It is said once per song and can be put away.
- Touch targets at least 48 px. Main actions in the lower half.
- Reserve confirms in place: "Reserved, 4th in line". No dialog.
- Every list row shows the song number; many videoke singers know theirs by heart.
- Skip asks for confirmation only while someone is singing. Undo is not possible there.
- Reordering offers "Move up", "Move down" and "Play next" as well as dragging.

## 6. TV screens

| Screen | Content |
| --- | --- |
| Start | One large button. Pressing it unlocks audio |
| Host pairing | One-time QR, "Control from this screen" |
| Idle | Room QR, PIN, web address, connected singers |
| Up next | Singer name largest, then song. 5 seconds |
| Native playback | Lyrics in the lower 60%; details in the top corners |
| Embedded video | Video with a details strip outside its frame |
| Menu | Large vertical list, opened with Enter |
| Problem | What happened, what Kantayo is doing, one action |

During native playback a small PIN remains in a corner so latecomers can join.

QR codes: at least 20% of screen height on idle, dark modules on `kapis`, with a full quiet zone.

### Physical remote

- Arrow keys, Enter and Back or Escape must reach everything.
- Exactly one item is focused at all times, and focus returns to where it was when a menu closes.
- Media keys work where the browser exposes them.
- Some TV browsers turn the remote into a mouse pointer. This is confirmed on a real 2019 Samsung, where no arrow keys reached the page. Every action must work with pointing and clicking alone, and large targets matter as much as focus.

## 7. Focus

4 px `mangga` outline with a 3 px gap; 6 px on the TV with a slight enlargement. Never remove an outline without a stronger replacement.

## 8. States

| State | Pattern |
| --- | --- |
| Loading | Unlit capiz panes in the shape of the content. After 5 seconds, explain |
| Empty queue | "Wala pang kanta. Reserve the first one!" with a button |
| Reconnecting | Slim bar; content stays visible, actions pause |
| Error | What happened and what to do. Never a raw code alone |
| Removed or ended | Full page with one clear next step |
| Host-only action | Hidden from guests rather than disabled |

### Paid plans

- Offer plans on the host's phone only. The TV may say "Continue on the host's phone", never show a payment form.
- Show the remaining free songs before the limit is reached. The current song always finishes.
- Guests see "The host can unlock more songs", with no pressure on them to pay.
- No countdown pressure, hidden renewals or hard-to-find cancellation.

## 9. Accessibility

- WCAG 2.2 AA for phone, host and admin.
- Queue changes and turn notices use polite live regions.
- Support 200% text zoom on phones.
- Icons that act have text labels.
- The displayed name of each singer accepts any script; long names truncate with the full name available.
