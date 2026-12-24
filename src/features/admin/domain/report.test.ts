import { expect, test } from "vitest";
import { splitCsv } from "./csv";
import { daysBefore, niceTop, toBins, today, usageCsv } from "./report";

test("a day begins at midnight in the Philippines", () => {
  expect(today(Date.parse("2026-12-24T15:59:59Z"))).toBe("2026-12-24");
  expect(today(Date.parse("2026-12-24T16:00:00Z"))).toBe("2026-12-25");
  expect(daysBefore("2026-03-01", 2)).toBe("2026-02-28");
  expect(daysBefore("2026-03-01", 1)).toBe("2026-03-01");
});

test("every day has a bar, and nothing is lost", () => {
  const days = [
    { day: "2026-02-27", started: 3 },
    { day: "2026-03-01", started: 4 },
  ];
  expect(toBins(days, "2026-02-27", "2026-03-01")).toEqual([
    { from: "2026-02-27", to: "2026-02-27", started: 3 },
    { from: "2026-02-28", to: "2026-02-28", started: 0 },
    { from: "2026-03-01", to: "2026-03-01", started: 4 },
  ]);
  // A leap year with one song every day, shown by week
  const year = Array.from({ length: 366 }, (_, n) => ({
    day: new Date(Date.UTC(2028, 0, 1 + n)).toISOString().slice(0, 10),
    started: 1,
  }));
  const weeks = toBins(year, "2028-01-01", "2028-12-31");
  expect(weeks).toHaveLength(53);
  expect(weeks[52]).toEqual({
    from: "2028-12-30",
    to: "2028-12-31",
    started: 2,
  });
  expect(weeks.reduce((sum, { started }) => sum + started, 0)).toBe(366);
});

test.each([
  [0, 1],
  [1, 1],
  [3, 5],
  [10, 10],
  [11, 20],
  [51, 100],
  [1200, 2000],
])("an axis for %i ends at %i", (highest, top) => {
  expect(niceTop(highest)).toBe(top);
});

test("a title cannot become a formula in a spreadsheet", () => {
  const row = {
    number: 10001,
    title: '=HYPERLINK("http://evil.example","x")',
    artist: "-1+1",
    provider: "youtube",
    videoId: "-abcdefghij",
    licensor: 'Us, "Inc"',
    reference: null,
    started: 3,
    completed: 2,
    failed: 0,
    playedMs: 90_000,
  };
  expect(splitCsv(usageCsv([row]))[1]!.cells).toEqual([
    ...["10001", `'=HYPERLINK("http://evil.example","x")`, "'-1+1"],
    ...["youtube", "'-abcdefghij", 'Us, "Inc"', "", "3", "2", "0", "1.5"],
  ]);
});
