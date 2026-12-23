export type Word = { text: string; startMs: number; endMs: number };
export type Line = { startMs: number; endMs: number; words: Word[] };

const text = [
  ["Kanta ", "tayo, ", "kahit ", "saan"],
  ["Isa, ", "dalawa, ", "tatlo, ", "apat"],
  ["Kanta ", "tayo, ", "kahit ", "saan"],
  ["Isa, ", "dalawa, ", "tatlo, ", "apat"],
];

/** Our own words, timed to the beeps in song.mp3. */
export const lines: Line[] = text.map((words, line) => {
  const startMs = 4000 + line * 4500;
  return {
    startMs,
    endMs: startMs + 3000,
    words: words.map((word, index) => ({
      text: word,
      startMs: startMs + index * 750,
      endMs: startMs + (index + 1) * 750,
    })),
  };
});

/** The line to show at a time: the current one, or the next one coming. */
export function lineAt(ms: number) {
  const index = lines.findIndex((line) => ms < line.endMs + 600);
  return index === -1 ? lines.length - 1 : index;
}

/** How far each word is filled, from 0 to 1. */
export function wordFill(word: Word, ms: number) {
  return Math.min(
    1,
    Math.max(0, (ms - word.startMs) / (word.endMs - word.startMs)),
  );
}
