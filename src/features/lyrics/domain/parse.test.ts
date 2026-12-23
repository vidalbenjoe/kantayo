import { describe, expect, test } from "vitest";
import { lyricsDocument } from "@/shared/contracts/lyrics";
import { parseLyrics } from "./parse";
import { checkTimes } from "./rules";

const minute = 60_000;
const lrc = (...lines: string[]) =>
  parseLyrics("lrc", lines.join("\n"), minute);
const lines = (...source: string[]) => lrc(...source).document?.lines;
const messages = (...source: string[]) =>
  lrc(...source).problems.map(({ line, message }) => `${line}: ${message}`);

describe("LRC", () => {
  test("a line lasts until the next one, or eight seconds", () => {
    expect(lines("[00:01.50]Isa", "[00:03.250]Dalawa")).toEqual([
      { startMs: 1500, endMs: 3250, text: "Isa" },
      { startMs: 3250, endMs: 11_250, text: "Dalawa" },
    ]);
    expect(lrc("[00:01]Isa").document!.granularity).toBe("line");
  });

  test("an empty line ends the one before it, and the song ends the last", () => {
    expect(lines("[00:01.00]Isa", "[00:02.00]", "[00:58.00]Dulo")).toEqual([
      { startMs: 1000, endMs: 2000, text: "Isa" },
      { startMs: 58_000, endMs: 60_000, text: "Dulo" },
    ]);
  });

  test("several times repeat a line, in the order of the song", () => {
    const found = lines("[00:30.00][00:10.00]Koro", "[00:20.00]Taludtod")!;
    expect(found.map(({ startMs, text }) => [startMs, text])).toEqual([
      [10_000, "Koro"],
      [20_000, "Taludtod"],
      [30_000, "Koro"],
    ]);
  });

  test.each([
    ["+500", 9500],
    ["500", 9500],
    ["-500", 10_500],
  ])("an offset of %s moves lyrics to %i", (offset, startMs) => {
    expect(lines(`[offset:${offset}]`, "[00:10.00]Isa")![0]!.startMs).toBe(
      startMs,
    );
  });

  test("tags are suggestions, never lyrics", () => {
    const { document, suggestions, problems } = lrc(
      "[ti: Niño ng Dagat ]",
      "[ar:Marikit Demo]",
      "[by:someone]",
      "[00:01.00]Isa",
    );
    expect(suggestions).toEqual({
      title: "Niño ng Dagat",
      artist: "Marikit Demo",
    });
    expect([document!.lines.length, problems]).toEqual([1, []]);
  });

  test("reads files from any computer, with any letters", () => {
    const { document } = parseLyrics(
      "lrc",
      "\uFEFF[00:01.00]  Ang   niño’y “umaawit”\r\n[00:05.00]Ñ <b>\r\n",
      minute,
    );
    expect(document!.lines.map(({ text }) => text)).toEqual([
      "Ang niño’y “umaawit”",
      "Ñ <b>",
    ]);
  });

  test("says what is wrong, on which line, and keeps the rest", () => {
    expect(
      messages(
        "Walang oras",
        "[00:01.00]Isa",
        "",
        "[00:01.00]Kasabay",
        "[offset:abc]",
        "[02:00.00]Huli na",
        `[00:05.00]${"a".repeat(201)}`,
      ),
    ).toEqual([
      "1: This line has no time, so it was left out.",
      "4: Another line has the same time, so this one was left out.",
      "5: The offset is not a number of milliseconds.",
      "6: This line starts after the song ends, so it was left out.",
      "7: Longer than 200 characters, so it was left out.",
    ]);
  });

  test.each(["", "Mga salita lang", "[00:99.00]Mali", "[00:01.00]"])(
    "refuses %j, which has nothing to show",
    (source) => {
      expect(lrc(source).document).toBeNull();
      expect(lrc(source).problems.length).toBeGreaterThan(0);
    },
  );

  test("keeps at most 500 lines", () => {
    const many = Array.from(
      { length: 510 },
      (_, n) => `[00:${(n / 10).toFixed(1).padStart(4, "0")}]${n}`,
    );
    const { document, problems } = lrc(...many);
    expect([document!.lines.length, problems.length]).toEqual([500, 10]);
  });
});

describe("Enhanced LRC", () => {
  test("gives every word its own time", () => {
    const { document, problems } = lrc(
      "[00:10.00]<00:10.00>Isa <00:10.50>dalawa <00:11.50>",
      "[00:20.00]Tatlo",
    );
    expect(problems).toEqual([]);
    expect(document!.granularity).toBe("word");
    expect(document!.lines[0]).toEqual({
      startMs: 10_000,
      endMs: 11_500,
      text: "Isa dalawa",
      segments: [
        { startMs: 10_000, endMs: 10_500, text: "Isa " },
        { startMs: 10_500, endMs: 11_500, text: "dalawa" },
      ],
    });
    expect(document!.lines[1]!.segments).toBeUndefined();
  });

  test("accepts the space on either side of the time", () => {
    const after = lines(
      "[00:10.00]<00:10.00> Isa <00:10.50> dalawa <00:11.50>",
    );
    expect(after).toEqual(
      lines("[00:10.00]<00:10.00>Isa <00:10.50>dalawa<00:11.50>"),
    );
  });

  test("words without spaces between them are syllables", () => {
    const { document } = lrc("[00:10]<00:10>Kan<00:10.3>ta <00:11>tayo<00:12>");
    expect(document!.granularity).toBe("syllable");
    expect(document!.lines[0]!.text).toBe("Kanta tayo");
  });

  test("a time without a word is a rest", () => {
    const [line] = lines("[00:10]<00:10>Isa <00:10.4><00:12>dalawa<00:13>")!;
    expect(
      line!.segments!.map(({ startMs, endMs }) => [startMs, endMs]),
    ).toEqual([
      [10_000, 10_400],
      [12_000, 13_000],
    ]);
  });

  test("the last word lasts a second when the file does not say", () => {
    expect(lines("[00:10]<00:10>Isa <00:11>dalawa")![0]!.endMs).toBe(12_000);
    expect(
      lines("[00:10]<00:10>Isa <00:11>dalawa", "[00:11.4]Tatlo")![0]!.endMs,
    ).toBe(11_400);
  });

  test("repeats and offsets move the words too", () => {
    const found = lines(
      "[offset:1000]",
      "[00:10][00:30]<00:10>Isa <00:11>dalawa<00:12>",
    )!;
    expect(found.map((line) => line.segments![1]!.startMs)).toEqual([
      10_000, 30_000,
    ]);
    expect(found.map(({ endMs }) => endMs)).toEqual([11_000, 31_000]);
  });

  test.each([
    "[00:10]<00:12>Isa <00:11>dalawa<00:13>",
    "[00:10]<00:09>Isa <00:11>dalawa<00:13>",
    "[00:10]<00:10>Isa <00:22>dalawa<00:23>",
  ])("impossible times in %s colour the whole line instead", (source) => {
    const { document, problems } = lrc(source, "[00:20]Tatlo");
    expect(document!.lines[0]).toEqual({
      startMs: 10_000,
      endMs: 18_000,
      text: "Isa dalawa",
    });
    expect(problems[0]!.message).toMatch(/out of order/);
  });
});

describe("JSON", () => {
  const good = {
    version: 1,
    granularity: "word",
    lines: [
      {
        startMs: 1000,
        endMs: 2000,
        text: "Isa pa",
        segments: [
          { startMs: 1000, endMs: 1500, text: "Isa " },
          { startMs: 1500, endMs: 2000, text: "pa" },
        ],
      },
      { startMs: 3000, endMs: 4000, text: "Muli" },
    ],
  };
  const json = (change: (copy: typeof good) => unknown) => {
    const copy = structuredClone(good);
    return parseLyrics("json", JSON.stringify(change(copy) ?? copy), minute);
  };

  test("is used exactly as it is", () => {
    expect(json(() => undefined)).toEqual({
      document: good,
      problems: [],
      suggestions: {},
    });
  });

  test.each<[string, (copy: typeof good) => unknown, number]>([
    ["another version", (c) => ({ ...c, version: 2 }), 1],
    ["an unknown field", (c) => ({ ...c, html: "<b>" }), 1],
    ["no lines", (c) => ({ ...c, lines: [] }), 1],
    ["a missing text", (c) => ((c.lines[1]!.text = ""), undefined), 2],
    ["a line that ends early", (c) => void (c.lines[1]!.endMs = 3000), 2],
    ["lines that overlap", (c) => void (c.lines[1]!.startMs = 1999), 1],
    ["a line after the song", (c) => void (c.lines[1]!.endMs = 62_001), 2],
    [
      "words that differ from the line",
      (c) => void (c.lines[0]!.text = "Isa po"),
      1,
    ],
    [
      "a word outside its line",
      (c) => void (c.lines[0]!.segments![1]!.endMs = 2001),
      1,
    ],
  ])("refuses %s and names the line", (_, change, line) => {
    const { document, problems } = json(change);
    expect(document).toBeNull();
    expect(problems[0]!.line).toBe(line);
  });

  test("refuses a file that is not JSON", () => {
    expect(parseLyrics("json", "[00:01]Isa", minute).document).toBeNull();
  });
});

test("whatever a file contains, the result is valid or nothing", () => {
  // A small generator with a fixed start, so that a failure can be repeated.
  let seed = 7;
  const random = (below: number) =>
    (seed = (seed * 48_271) % 2_147_483_647) % below;
  const pieces = [
    ...["Isa", " ", "ñ", "[", "]", "<", ">", "\n", "\r\n", "[offset:900]"],
    ...["[00:10.00]", "<00:10.40>", "<00:11>", "[00:12.5]", "<00:09.9>"],
    ...["[00:59.9]", "[99:59.999]", "[00:00.00]", "\n[00:20.00]<00:20.00>"],
  ];
  let usable = 0;
  for (let run = 0; run < 5000; run++) {
    const file = Array.from(
      { length: 1 + random(25) },
      () => pieces[random(pieces.length)],
    ).join("");
    const { document } = parseLyrics("lrc", file, minute);
    if (!document) continue;
    usable++;
    expect(lyricsDocument.safeParse(document).error, file).toBeUndefined();
    expect(checkTimes(document, minute), file).toEqual([]);
  }
  expect(usable).toBeGreaterThan(1000);
});
