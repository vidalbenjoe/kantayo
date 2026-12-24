import type { Report, UsageRow } from "@/shared/contracts/admin";

const oneDay = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Today in the Philippines, where reports have their days. */
export function today(now = Date.now()) {
  return isoDay(now + 8 * 3_600_000);
}

/** The first of a number of days that end with this one. */
export const daysBefore = (to: string, days: number) =>
  isoDay(Date.parse(to) - (days - 1) * oneDay);

export type Bin = { from: string; to: string; started: number };

/**
 * One bar for every day, also for days without songs. Long periods get one bar
 * a week, as hundreds of thin bars show nothing.
 */
export function toBins(days: Report["days"], from: string, to: string): Bin[] {
  const count = Math.round((Date.parse(to) - Date.parse(from)) / oneDay) + 1;
  const width = count > 100 ? 7 : 1;
  const bins: Bin[] = [];
  for (let start = 0; start < count; start += width) {
    const first = Date.parse(from) + start * oneDay;
    const last = Math.min(first + (width - 1) * oneDay, Date.parse(to));
    bins.push({ from: isoDay(first), to: isoDay(last), started: 0 });
  }
  for (const { day, started } of days) {
    const at = Math.floor(
      (Date.parse(day) - Date.parse(from)) / oneDay / width,
    );
    const bin = bins[at];
    if (bin) bin.started += started;
  }
  return bins;
}

/** Up to the next number that is easy to read: 1, 2, 5, 10, 20, 50, … */
export function niceTop(highest: number) {
  if (highest <= 1) return 1;
  const power = 10 ** Math.floor(Math.log10(highest));
  return [1, 2, 5, 10].map((n) => n * power).find((n) => n >= highest)!;
}

/**
 * Text for a cell that a spreadsheet will open. Titles come from strangers, and
 * one that begins like a formula would otherwise be run.
 */
function cell(value: string | number | null) {
  if (typeof value === "number") return String(value);
  const text = (value ?? "").replace(/\s+/g, " ");
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** A file for a licensor, with one row per song and permission. */
export function usageCsv(rows: UsageRow[]) {
  const header = [
    ...["number", "title", "artist", "from", "video", "permission by"],
    ...["reference", "started", "sung to the end", "failed", "minutes"],
  ];
  const lines = rows.map((row) => [
    ...[row.number, row.title, row.artist, row.provider ?? "", row.videoId],
    ...[row.licensor, row.reference, row.started, row.completed, row.failed],
    Math.round(row.playedMs / 6000) / 10,
  ]);
  return `\uFEFF${[header, ...lines].map((line) => line.map(cell).join(",")).join("\r\n")}\r\n`;
}
