import type { LyricsDocument } from "@/shared/contracts/lyrics";

/** Something wrong in a lyrics file. The number counts lines from 1. */
export type LyricsProblem = { line: number; message: string };

/** Lyrics may run slightly past the music, for example into a fade-out. */
const allowedOverrunMs = 2000;

/**
 * What the shape alone cannot say. Lines may not overlap, because the screen
 * shows one line as being sung.
 */
export function checkTimes(
  { lines }: LyricsDocument,
  durationMs: number,
): LyricsProblem[] {
  const problems: LyricsProblem[] = [];
  lines.forEach((line, index) => {
    const say = (message: string) =>
      problems.push({ line: index + 1, message });
    const next = lines[index + 1];
    if (line.endMs <= line.startMs) say("The line ends before it starts.");
    if (next && next.startMs < line.endMs) {
      say("The next line starts before this one ends.");
    }
    if (line.endMs > durationMs + allowedOverrunMs) {
      say("The line continues after the song has ended.");
    }
    if (!line.segments) return;
    let from = line.startMs;
    for (const segment of line.segments) {
      if (
        segment.startMs < from ||
        segment.endMs <= segment.startMs ||
        segment.endMs > line.endMs
      ) {
        say("The word times are out of order or outside the line.");
        break;
      }
      from = segment.endMs;
    }
    if (line.segments.map(({ text }) => text).join("") !== line.text) {
      say("The words do not add up to the text of the line.");
    }
  });
  return problems;
}
