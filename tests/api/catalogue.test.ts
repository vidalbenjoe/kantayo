import { describe, expect, test } from "vitest";
import type { CatalogFilters, SongPage } from "@/shared/contracts/catalog";
import { Person } from "./client";

// Uses the invented songs in supabase/seed.sql.
const search = (query: string, person = new Person()) =>
  person.call<SongPage>("GET", `/songs?${query}`);

describe("songs", () => {
  test("shows what a songbook needs, and nothing internal", async () => {
    const { body } = await search("q=nino");
    expect(body.data.songs).toEqual([
      {
        id: expect.any(String),
        number: expect.any(Number),
        title: "Niño ng Dagat",
        artist: "Marikit Demo",
        language: "fil",
        genre: "Folk",
        year: 2011,
        explicit: false,
        durationMs: expect.any(Number),
        isYouTube: false,
      },
    ]);
  });

  test("is found by its number", async () => {
    const all = await search("");
    const song = all.body.data.songs[7]!;
    const { body } = await search(`q=${song.number}`);
    expect(body.data.songs[0]).toEqual(song);
  });

  test("pages through every song once", async () => {
    const seen: number[] = [];
    let cursor: string | null = "";
    do {
      const { body }: { body: { data: SongPage } } = await search(
        cursor ? `cursor=${cursor}` : "",
      );
      seen.push(...body.data.songs.map((song) => song.number));
      cursor = body.data.nextCursor;
    } while (cursor);
    // At least the samples. Somebody may have added songs of their own.
    expect(seen.length).toBeGreaterThanOrEqual(44);
    expect(new Set(seen).size).toBe(seen.length);
  });

  test("combines words with filters", async () => {
    const { body } = await search("q=sa&genre=folk&language=ceb");
    expect(body.data.songs.map((song) => song.title)).toEqual([
      "Dalan sa Balay",
    ]);
  });

  test.each([
    ["a made-up cursor", "cursor=abc"],
    [
      "a cursor with other contents",
      `cursor=${Buffer.from('{"rank":"1"}').toString("base64url")}`,
    ],
    ["an unknown field", "sort=price"],
    ["a very long search", `q=${"a".repeat(101)}`],
    ["a strange genre", "genre=%27%3B--"],
  ])("refuses %s", async (_, query) => {
    expect((await search(query)).code).toBe("INVALID_INPUT");
  });

  test.each([
    "q=%27%29%3B%20qqzxxqzz--",
    "q=%25",
    "q=%5C",
    "genre=nothing",
    "q=%F0%9F%8E%A4",
  ])("%s finds nothing and breaks nothing", async (query) => {
    const answer = await search(query);
    expect([answer.code, answer.body.data?.songs]).toEqual(["OK", []]);
  });

  test("a zero byte counts as a space", async () => {
    const { body } = await search("q=nino%00dagat");
    expect(body.data.songs.map((song) => song.title)).toEqual([
      "Niño ng Dagat",
    ]);
  });

  test("may be kept by the network, but errors and rooms may not", async () => {
    const found = await search("q=nino");
    expect(found.headers.get("cache-control")).toContain("s-maxage=60");
    expect(found.headers.get("set-cookie")).toBeNull();
    expect((await search("cursor=abc")).headers.get("cache-control")).toBe(
      "no-store",
    );
  });
});

test("filters list what the songbook has", async () => {
  const { body } = await new Person().call<CatalogFilters>(
    "GET",
    "/catalog/filters",
  );
  expect(body.data.languages).toEqual(["fil", "en", "ceb"]);
  expect(body.data.genres[0]).toEqual({ slug: "opm-pop", name: "OPM Pop" });
});
