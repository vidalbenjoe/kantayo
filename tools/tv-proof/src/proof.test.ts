// @vitest-environment node
import { expect, test } from "vitest";
import { createSmoothClock } from "./clock";
import { lineAt, lines, wordFill } from "./lyrics";

test("coarse updates become smooth and never run backwards", () => {
  const clock = createSmoothClock();
  let previous = 0;
  let worst = 0;
  for (let now = 0; now < 10_000; now += 16) {
    // A TV that updates every 100 ms, a little late.
    const raw = Math.floor(now / 100) * 100;
    const shown = clock(raw, now, true);
    expect(shown).toBeGreaterThanOrEqual(previous);
    worst = Math.max(worst, Math.abs(shown - now));
    previous = shown;
  }
  expect(worst).toBeLessThanOrEqual(20);
});

test("seeking back jumps at once, and pausing holds still", () => {
  const clock = createSmoothClock();
  clock(8000, 0, true);
  expect(clock(2000, 16, true)).toBe(2000);
  expect(clock(2000, 400, false)).toBe(2000);
});

test("a stalled player stops the lyrics after half a second", () => {
  const clock = createSmoothClock();
  clock(1000, 0, true);
  expect(clock(1000, 5000, true)).toBe(1500);
});

test("words fill between their start and end", () => {
  const word = lines[0]!.words[1]!;
  expect(wordFill(word, word.startMs)).toBe(0);
  expect(wordFill(word, (word.startMs + word.endMs) / 2)).toBe(0.5);
  expect(wordFill(word, word.endMs)).toBe(1);
  expect(lineAt(0)).toBe(0);
  expect(lineAt(lines[1]!.startMs)).toBe(1);
  expect(lineAt(999_999)).toBe(lines.length - 1);
});
