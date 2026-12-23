# Lyrics Engine Design

Status: Approved 2026-12-23.

## 1. Pipeline

```mermaid
flowchart LR
    L[LRC] --> P[Parsers]
    E[Enhanced LRC] --> P
    J[JSON] --> P
    P --> V[Validate and normalise]
    V --> D[LyricsDocument]
    D --> T[Timing engine]
    M[Media position] --> T
    T --> R[TV renderer]
```

Parsing happens once, at upload. The TV only ever receives a valid `LyricsDocument`. The original file is kept so it can be parsed again.

## 2. Canonical document

```ts
interface LyricsDocument {
  version: 1;
  language?: string;
  granularity: "line" | "word" | "syllable";
  lines: LyricLine[];
}
interface LyricLine {
  startMs: number;
  endMs: number;
  text: string;
  segments?: LyricSegment[];
  part?: string;              // Reserved for duets
}
interface LyricSegment {
  startMs: number;
  endMs: number;
  text: string;               // Includes its own trailing space
}
```

Rules checked at upload:
- Lines sorted by start; `endMs` is after `startMs`.
- Segments stay inside their line and join to exactly `text`.
- Nothing extends beyond the media duration by more than 2 seconds.
- At most 500 lines and 200 characters per line.

Structured JSON uploads use this same shape. Lyrics are plain text and are never rendered as HTML.

## 3. Parser behaviour

| Input | Handling |
| --- | --- |
| `[mm:ss.xx]` or `[mm:ss.xxx]` | Line start |
| Several timestamps on one line | Repeated as separate lines |
| `[offset:+/-ms]` | Applied while parsing. Positive values show lyrics earlier, the common convention |
| `<mm:ss.xx>` inside a line | Word start; a final marker ends the line |
| Empty timed line | Ends the previous line |
| Metadata tags | Offered as suggestions, never applied silently |
| Missing line end | Next line's start, or 8 seconds later at most |
| UTF-8 with or without BOM, CRLF or LF | Accepted |
| Malformed lines | Reported with line numbers; the upload is rejected if none are valid |

## 4. Timing

The media element's current position is the only clock. No timer accumulates time.

Each animation frame:

```text
raw       = engine.getPositionMs()
position  = smooth(raw)
lyricTime = position + trackOffset + deviceOffset
state     = locate(document, lyricTime)
render(state)
```

- **Offsets:** `trackOffset` fixes a badly timed file and is stored with the track. `deviceOffset` corrects speaker delay such as Bluetooth and is stored on that TV. A positive value makes lyrics appear earlier.
- **Smoothing:** some browsers update `currentTime` coarsely. Between updates, estimate from the last change and `performance.now()`, limited to 500 ms, and only while playing. A real 2019 Samsung TV updated about 10 times a second, with gaps up to 298 ms. Snap to the real value if they differ by more than 80 ms.
- **Pause and buffering:** freeze immediately.
- **Seek:** `locate` is a pure function using binary search, so any position gives the right state with no replay.

Because state depends only on document and time, it can be tested without a browser.

## 5. What `locate` returns

| Phase | Condition | Display |
| --- | --- | --- |
| `intro` | Before the first line, more than 4 s away | Title, artist, singer |
| `countdown` | Last 4 s before a line that follows an intro or break | Three dots emptying in time |
| `singing` | Inside a line | Current and next lines, progress |
| `gap` | Short pause under 8 s | Keep lines, highlight complete |
| `interlude` | Pause of 8 s or more | "Instrumental" with time remaining |
| `outro` | After the last line | Title and next singer |

A countdown needs at least 4 seconds of space. If the song starts singing sooner, the countdown is shortened.

## 6. Rendering

- Two lines, alternating top and bottom, in the videoke tradition: when the top line finishes it becomes the next upcoming line while the bottom is sung.
- Each line has two stacked copies: unsung below, sung above. The sung copy is revealed with `clip-path`, so letters fill smoothly.
- Fill position comes from measured segment widths, not character counts. Measurements repeat after fonts load or the size changes.
- Line-only timing changes the whole line's colour at its start. It must **not** fake a word-by-word sweep.
- Text has a dark outline and a darkened area behind it so any background stays readable.
- Long lines shrink to 80% at most, then wrap at a segment boundary.
- React renders when the line changes. Per-frame progress is written directly to the element's style.

### Settings

| Setting | Options | Stored |
| --- | --- | --- |
| Size | Medium, Large, Extra large | On the TV |
| Highlight colour | Four accessible presets | On the TV |
| Background dimming | 20% to 80% | On the TV |
| Device offset | -1000 to +1000 ms in 50 ms steps | On the TV |

## 7. Performance target

60 fps on Tier 1 and at least 30 fps on Tier 2, with under 4 ms of script per frame on Tier 1. If `clip-path` is slow on a real TV, fall back to segment-level colour changes. Phase 7 measures this before the visual design is finalised.

## 8. Test cases

- Fixtures for each format, including malformed input, `ñ` and curly quotes.
- `locate` at every boundary: exact start, exact end, 1 ms either side.
- Property test: state at time *t* is identical whether reached by playing or seeking.
- A click-track recording with known word times, for measuring real accuracy.
