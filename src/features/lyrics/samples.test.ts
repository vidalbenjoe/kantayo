// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { parseLyrics, type LyricsFormat } from "./domain/parse";

const samples: [title: string, file: string, durationMs: number][] = [
  ["Walang Uwian Hanggang Umaga", "walang-uwian.lrc", 40_000],
  ["Yakapin ang Umaga", "yakapin-ang-umaga.lrc", 24_000],
  ["Yugyog sa Sala", "yugyog-sa-sala.json", 20_000],
];

const quoted = (text: string) => `'${text.replace(/'/g, "''")}'`;

/**
 * The local database gets its lyrics from the real reader. When a sample or the
 * reader changes, run `pnpm test -u` to write the file again.
 */
test("the sample lyrics in the database match their files", async () => {
  const inserts = samples.map(([title, file, durationMs]) => {
    const source = readFileSync(`supabase/sample-media/lyrics/${file}`, "utf8");
    const format = file.split(".").pop() as LyricsFormat;
    const { document, problems } = parseLyrics(format, source, durationMs);
    expect(problems).toEqual([]);
    return [
      "insert into public.lyrics_tracks",
      "  (media_source_id, version, granularity, document, source_format, source_text, is_active)",
      `select m.id, 1, ${quoted(document!.granularity)}, ${quoted(JSON.stringify(document))}, ${quoted(format)}, ${quoted(source)}, true`,
      `from public.media_sources m join public.songs s on s.id = m.song_id where s.title = ${quoted(title)};`,
      "",
    ].join("\n");
  });
  const file = [
    "-- Written by src/features/lyrics/samples.test.ts. Do not edit.",
    ...inserts,
  ].join("\n");
  await expect(file).toMatchFileSnapshot("../../../supabase/seed-lyrics.sql");
});
