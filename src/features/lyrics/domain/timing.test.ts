import { describe, expect, test } from "vitest";
import type { LyricLine } from "@/shared/contracts/lyrics";
import { createSmoothClock } from "./clock";
import { createLocator, sungPart } from "./locate";
import { breakRows } from "./rows";

const line = (startMs: number, endMs: number): LyricLine => ({
  startMs,
  endMs,
  text: "x",
});
// Lines 0 to 2, a break of 10 seconds, then lines 3 and 4.
const song = [
  line(6000, 8000),
  line(8000, 10_000),
  line(12_000, 14_000),
  line(24_000, 26_000),
  line(26_000, 28_000),
];
const locate = createLocator({ lines: song });

describe("what the screen shows", () => {
  test.each([
    [0, "intro", null, null, null],
    [1999, "intro", null, null, null],
    [2000, "countdown", 0, 1, null],
    [5999, "countdown", 0, 1, null],
    [6000, "singing", 0, 1, 0],
    [7999, "singing", 0, 1, 0],
    [8000, "singing", 2, 1, 1],
    [9999, "singing", 2, 1, 1],
    [10_000, "gap", 2, 1, 1],
    [11_999, "gap", 2, 1, 1],
    [12_000, "singing", 2, null, 2],
    [14_000, "interlude", null, null, null],
    [19_999, "interlude", null, null, null],
    // A verse after a break starts at the top, although its number is odd.
    [20_000, "countdown", 3, 4, null],
    [24_000, "singing", 3, 4, 3],
    [27_999, "singing", null, 4, 4],
    [28_000, "outro", null, null, null],
    [-500, "intro", null, null, null],
  ])("at %i ms: %s", (time, phase, top, bottom, current) => {
    expect(locate(time)).toMatchObject({ phase, top, bottom, current });
  });

  test("a break needs eight seconds", () => {
    const shorter = createLocator({ lines: [line(0, 1000), line(8999, 9500)] });
    const exact = createLocator({ lines: [line(0, 1000), line(9000, 9500)] });
    expect([shorter(3000).phase, exact(3000).phase]).toEqual([
      "gap",
      "interlude",
    ]);
  });

  test("a song that starts early gets a shorter countdown", () => {
    const early = createLocator({ lines: [line(1500, 3000)] });
    expect(early(0)).toMatchObject({ phase: "countdown", leftMs: 1500 });
  });

  test("a line stays in its place from waiting until it has been sung", () => {
    for (let time = 0; time < 28_000; time += 10) {
      const now = locate(time);
      const soon = locate(time + 10);
      for (const place of ["top", "bottom"] as const) {
        const other = place === "top" ? "bottom" : "top";
        if (now[place] !== null) expect(soon[other]).not.toBe(now[place]);
      }
    }
  });
});

describe("the sung part", () => {
  const words: LyricLine = {
    startMs: 1000,
    endMs: 4000,
    text: "Isa pa",
    segments: [
      { startMs: 1000, endMs: 2000, text: "Isa " },
      { startMs: 3000, endMs: 4000, text: "pa" },
    ],
  };
  test.each([
    [999, 0, 0],
    [1000, 0, 0],
    [1500, 0, 0.5],
    [2000, 1, 0],
    // The colour waits during a rest.
    [2999, 1, 0],
    [3250, 1, 0.25],
    [4000, 2, 0],
  ])("at %i ms: %i whole words and %f", (time, segments, fraction) => {
    expect(sungPart(words, time)).toEqual({ segments, fraction });
  });

  test("a line without word times never moves gradually", () => {
    for (let time = 0; time < 9000; time += 100) {
      const { segments, fraction } = sungPart(song[0]!, time);
      expect([segments, fraction]).toEqual([time >= 6000 ? 1 : 0, 0]);
    }
  });
});

/** Plays with a browser that updates its position only sometimes. */
function play(updateEveryMs: () => number, frames = 1200) {
  const read = createSmoothClock();
  let given = 0;
  let nextUpdate = 0;
  const seen: { real: number; shown: number }[] = [];
  for (let frame = 0; frame < frames; frame++) {
    const real = frame * (1000 / 60);
    if (real >= nextUpdate) {
      given = real;
      nextUpdate = real + updateEveryMs();
    }
    seen.push({ real, shown: read(given, true, 5000 + real) });
  }
  return seen;
}

describe("the clock", () => {
  test("stays close to the media on a TV that updates irregularly", () => {
    // Measured on a real 2019 TV: about every 100 ms, with gaps up to 298.
    let turn = 0;
    const seen = play(() => [90, 110, 100, 298][turn++ % 4]!);
    for (const { real, shown } of seen) {
      expect(Math.abs(real - shown)).toBeLessThan(20);
    }
    const steps = seen.slice(1).map((now, at) => now.shown - seen[at]!.shown);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...steps)).toBeLessThan(30);
  });

  test("stops at once for a pause, and jumps at once for a seek", () => {
    const read = createSmoothClock();
    read(1000, true, 0);
    expect(read(1000, true, 200)).toBe(1200);
    expect(read(1190, false, 210)).toBe(1190);
    expect(read(1190, false, 9000)).toBe(1190);
    expect(read(1190, true, 9001)).toBe(1191);
    expect(read(60_000, true, 9100)).toBe(60_000);
    expect(read(5000, true, 9110)).toBe(5000);
  });

  test("does not run on when the media hangs", () => {
    const read = createSmoothClock();
    let shown = 0;
    let before = 0;
    for (let now = 0; now < 5000; now += 16) {
      shown = read(1000, true, now);
      expect(shown).toBeGreaterThanOrEqual(before);
      before = shown;
    }
    expect(shown).toBe(1500);
  });
});

test("playing to a moment and jumping there show the same", () => {
  let position = 0;
  const read = createSmoothClock();
  for (let now = 0; now < 28_000; now += 16) {
    position = read(now, true, now);
    const jumped = createSmoothClock()(now, true, 123_456);
    expect(locate(position)).toEqual(locate(jumped));
  }
});

describe("breaking a long line", () => {
  const any = () => true;
  test("shares the width", () => {
    expect(breakRows([10, 10, 10, 10], any, 2)).toEqual([0, 2]);
    expect(breakRows([30, 5, 5, 5], any, 2)).toEqual([0, 1]);
    expect(breakRows([10, 10, 10], any, 1)).toEqual([0]);
  });
  test("never inside a word", () => {
    expect(breakRows([10, 10, 10, 10], (at) => at === 3, 2)).toEqual([0, 3]);
    expect(breakRows([10, 10], () => false, 2)).toEqual([0]);
  });
});
