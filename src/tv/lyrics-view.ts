import {
  countdownMs,
  createLocator,
  sungPart,
  type LyricState,
} from "@/features/lyrics/domain/locate";
import { breakRows } from "@/features/lyrics/domain/rows";
import type { LyricLine, LyricsDocument } from "@/shared/contracts/lyrics";
import { h } from "./dom";
import {
  colours,
  getLyricsSettings,
  onLyricsSettings,
  sizes,
} from "./lyrics-settings";

const dots = 3;
/** The part of the screen's width that a line may fill. */
const lineWidth = 0.9;
/** A line shrinks this far before it is broken in two. */
const smallest = 0.8;

type Row = {
  sung: HTMLElement;
  marker: HTMLElement;
  /** The number of the row's first piece, and where every piece ends in px. */
  first: number;
  ends: number[];
  /** What was drawn last, to leave the page alone when nothing moves. */
  drawn: number;
};
type Slot = { element: HTMLElement; line: number | null; rows: Row[] };

/** Draws lyrics for any moment that it is given. It keeps no time of its own. */
export function createLyricsView(document: Pick<LyricsDocument, "lines">) {
  const { lines } = document;
  const locate = createLocator(document);
  const makeSlot = (): Slot => ({
    element: h("div", "lyric"),
    line: null,
    rows: [],
  });
  const slots = { top: makeSlot(), bottom: makeSlot() };
  const note = h("p", "lyric-note");
  const shade = h("div", "shade");
  const element = h(
    "div",
    "lyrics",
    shade,
    h("div", "lines", note, slots.top.element, slots.bottom.element),
  );
  let shownNote = "";

  /** Everything is measured, so it must be built again when sizes change. */
  function reset() {
    const { colour, dimPercent } = getLyricsSettings();
    element.style.setProperty("--sung", colours[colour].hex);
    shade.style.opacity = String(dimPercent / 100);
    for (const slot of [slots.top, slots.bottom]) slot.line = null;
  }
  reset();
  const forget = onLyricsSettings(reset);
  window.addEventListener("resize", reset);
  // Text is measured with the right font only after it has arrived.
  void window.document.fonts?.ready.then(reset);

  function build(slot: Slot, index: number | null) {
    slot.line = index;
    slot.rows = [];
    slot.element.textContent = "";
    const line = index === null ? undefined : lines[index];
    if (!line) return;

    const pieces = piecesOf(line);
    // Sizes are for a 1920 by 1080 screen, and follow its height when it is wide.
    const scale = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    const size = sizes[getLyricsSettings().size].px * scale;
    const room = window.innerWidth * lineWidth;
    const { style } = slot.element;

    style.fontSize = `${size}px`;
    const whole = makeRow(slot, pieces, 0);
    const total = whole.ends[whole.ends.length - 1]!;
    if (total * smallest <= room) {
      slot.rows = [whole];
      if (total <= room) return;
      // Measuring again is more exact than calculating.
      style.fontSize = `${(size * room) / total}px`;
      slot.element.textContent = "";
      slot.rows = [makeRow(slot, pieces, 0)];
      return;
    }

    const widths = whole.ends.map((end, at) => end - (whole.ends[at - 1] ?? 0));
    const starts = breakRows(
      widths,
      (piece) => pieces[piece - 1]!.endsWith(" "),
      2,
    );
    const widest = Math.max(
      ...starts.map((from, row) =>
        widths
          .slice(from, starts[row + 1])
          .reduce((sum, width) => sum + width, 0),
      ),
    );
    style.fontSize = `${size * Math.min(1, room / widest)}px`;
    slot.element.textContent = "";
    slot.rows = starts.map((from, row) =>
      makeRow(slot, pieces.slice(from, starts[row + 1]), from),
    );
  }

  /** The same words twice, one above the other. The upper ones are uncovered. */
  function makeRow(slot: Slot, pieces: string[], first: number): Row {
    const text = pieces.join("").replace(/ $/, "");
    const plain = h("span", "plain", text);
    const sung = h("span", "sung", text);
    const marker = h("i", "marker");
    sung.setAttribute("aria-hidden", "true");
    const row = h("div", "row", plain, sung, marker);
    slot.element.appendChild(row);

    const node = plain.firstChild!;
    const left = plain.getBoundingClientRect().left;
    const range = window.document.createRange();
    range.setStart(node, 0);
    let letters = 0;
    const ends = pieces.map((piece) => {
      letters = Math.min(text.length, letters + piece.length);
      range.setEnd(node, letters);
      return range.getBoundingClientRect().right - left;
    });
    return { sung, marker, first, ends, drawn: -1 };
  }

  function colour(slot: Slot, done: number, fraction: number) {
    for (const row of slot.rows) {
      const { ends, first } = row;
      const at = done - first;
      const width = ends[ends.length - 1]!;
      const start = ends[at - 1] ?? 0;
      const x =
        at < 0
          ? 0
          : at >= ends.length
            ? width
            : start + (ends[at]! - start) * fraction;
      const rounded = Math.round(x * 10) / 10;
      if (row.drawn === rounded) continue;
      row.drawn = rounded;
      row.sung.style.opacity = x > 0 ? "1" : "0";
      // The edges reach outside the letters, to include their outline.
      const right = x >= width ? "-0.2em" : `${width - rounded}px`;
      row.sung.style.clipPath = `inset(-0.2em ${right} -0.2em -0.2em)`;
      row.marker.style.transform = `translateX(${rounded}px)`;
      row.marker.style.opacity = x > 0 && x < width ? "1" : "0";
    }
  }

  return {
    element,
    render(timeMs: number) {
      const state = locate(timeMs);
      for (const place of ["top", "bottom"] as const) {
        const slot = slots[place];
        const index = state[place];
        if (slot.line !== index) build(slot, index);
        const line = index === null ? undefined : lines[index];
        if (!line) continue;
        const isCurrent = index === state.current;
        slot.element.classList.toggle("is-current", isCurrent);
        slot.element.classList.toggle("is-whole", !line.segments);
        const { segments, fraction } = isCurrent
          ? sungPart(line, timeMs)
          : { segments: 0, fraction: 0 };
        // Without word times the line has one part: all of it.
        if (line.segments) colour(slot, segments, fraction);
        else colour(slot, segments ? Infinity : 0, 0);
      }
      const text = noteFor(state);
      if (text !== shownNote) {
        shownNote = text;
        note.textContent = text;
        note.classList.toggle("dots", state.phase === "countdown");
      }
    },
    dispose() {
      forget();
      window.removeEventListener("resize", reset);
      element.remove();
    },
  };
}

/** The parts that can be coloured, or the words when there is only the line. */
const piecesOf = ({ segments, text }: LyricLine) =>
  segments ? segments.map((segment) => segment.text) : text.match(/\S+ ?/g)!;

function noteFor({ phase, leftMs }: LyricState) {
  if (phase === "countdown") {
    return "●".repeat(Math.max(1, Math.ceil((leftMs / countdownMs) * dots)));
  }
  if (phase !== "intro" && phase !== "interlude") return "";
  const seconds = Math.ceil(leftMs / 1000);
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return phase === "intro"
    ? `Singing starts in ${time}`
    : `Instrumental · ${time}`;
}
