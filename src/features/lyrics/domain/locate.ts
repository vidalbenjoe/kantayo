import type { LyricLine, LyricsDocument } from "@/shared/contracts/lyrics";

/** How long before singing the dots appear. */
export const countdownMs = 4000;
/** A shorter rest keeps the lines on screen. */
export const breakMs = 8000;

export type LyricPhase =
  "intro" | "countdown" | "singing" | "gap" | "interlude" | "outro";

export type LyricState = {
  phase: LyricPhase;
  /** The lines on screen, by number. */
  top: number | null;
  bottom: number | null;
  /** The line that is being sung, or has just been. */
  current: number | null;
  /** Until the next line starts. Only for phases that wait for one. */
  leftMs: number;
};

/** Gives, for any moment, what the screen shows. Playing or jumping there makes no difference. */
export function createLocator({ lines }: Pick<LyricsDocument, "lines">) {
  // A break starts a new verse, and every verse starts at the top.
  const verseStarts = lines.map(() => 0);
  for (let at = 1; at < lines.length; at++) {
    const rest = lines[at]!.startMs - lines[at - 1]!.endMs;
    verseStarts[at] = rest >= breakMs ? at : verseStarts[at - 1]!;
  }

  /** The last line that has started, or -1. */
  function lastStarted(timeMs: number) {
    let low = 0;
    let high = lines.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (lines[middle]!.startMs <= timeMs) low = middle + 1;
      else high = middle;
    }
    return low - 1;
  }

  /** A line and the one after it, which wait in turns at the top and bottom. */
  function pair(at: number) {
    const following = verseStarts[at + 1] === verseStarts[at] ? at + 1 : null;
    return (at - verseStarts[at]!) % 2 === 0
      ? { top: at, bottom: following }
      : { top: following, bottom: at };
  }

  return function locate(timeMs: number): LyricState {
    const at = lastStarted(timeMs);
    const line = lines[at];
    const next = lines[at + 1];
    const leftMs = next ? next.startMs - timeMs : 0;
    const nothing = { top: null, bottom: null, current: null, leftMs };

    if (line && timeMs < line.endMs) {
      return { phase: "singing", ...pair(at), current: at, leftMs };
    }
    if (!next) return { phase: "outro", ...nothing };
    if (line && next.startMs - line.endMs < breakMs) {
      return { phase: "gap", ...pair(at), current: at, leftMs };
    }
    if (leftMs <= countdownMs) {
      return { ...nothing, phase: "countdown", ...pair(at + 1) };
    }
    return { phase: line ? "interlude" : "intro", ...nothing };
  };
}

/**
 * How far a line has been sung: a number of whole segments, and the sung part
 * of the next one. A line without word times is coloured as a whole, because a
 * moving edge would claim to know something that nobody has told us.
 */
export function sungPart(line: LyricLine, timeMs: number) {
  const { segments } = line;
  if (!segments) {
    return { segments: timeMs >= line.startMs ? 1 : 0, fraction: 0 };
  }
  let done = 0;
  while (done < segments.length && segments[done]!.endMs <= timeMs) done++;
  const part = segments[done];
  const fraction = part
    ? Math.max(0, (timeMs - part.startMs) / (part.endMs - part.startMs))
    : 0;
  return { segments: done, fraction };
}
