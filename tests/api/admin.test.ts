import { randomUUID } from "node:crypto";
import { globSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, test } from "vitest";
import type {
  AdminMe,
  AdminSongDetail,
  AdminSongPage,
  BeginUpload,
  ImportCheck,
  ImportResult,
  LyricsUpload,
  Rights,
} from "@/shared/contracts/admin";
import type { SongPage } from "@/shared/contracts/catalog";
import type { PlayableDescriptor } from "@/shared/contracts/player";
import { Person } from "./client";
import { baseUrl } from "./server";

let admin: Person;
let rights: Rights;
beforeAll(async () => {
  admin = await Person.admin("editor");
  rights = (
    await admin.call<Rights>("POST", "/admin/rights", permission("Test"))
  ).body.data;
}, 30_000);

const permission = (licensor: string, validUntil: string | null = null) => ({
  licensor,
  basis: "owned",
  reference: "Made for a test",
  territories: ["PH"],
  covers: ["all"],
  validFrom: "2026-01-01",
  validUntil,
  notes: "",
});
/** Nobody else has this word in a title. */
const word = () => `Zq${randomUUID().slice(0, 8)}`;
const song = (title: string) => ({
  title,
  artist: "Koro Pansubok",
  language: "fil",
  genre: "folk",
  year: 2001,
  explicit: false,
});
const create = async (title = word()) =>
  (await admin.call<AdminSongDetail>("POST", "/admin/songs", song(title))).body
    .data;
const isFound = async (title: string) =>
  (await new Person().call<SongPage>("GET", `/songs?q=${title}`)).body.data
    .songs.length > 0;
const sample = (name: string) =>
  readFileSync(`supabase/sample-media/samples/${name}`);

async function upload(
  sourceId: string,
  kind: string,
  mimeType: string,
  content: Buffer,
  durationMs: number | null = null,
) {
  const begun = await admin.call<BeginUpload>("POST", "/admin/uploads", {
    sourceId,
    kind,
    mimeType,
    bytes: content.length,
  });
  const sent = await fetch(new URL(begun.body.data.url, baseUrl), {
    method: "PUT",
    headers: { "Content-Type": mimeType },
    body: new Uint8Array(content),
  });
  const path = `/admin/uploads/${begun.body.data.uploadId}/complete`;
  const done = await admin.call<AdminSongDetail>("POST", path, { durationMs });
  return { sent: sent.status, done, path };
}

describe("who may enter", () => {
  const id = randomUUID();
  const endpoints: Record<string, object | undefined> = {
    "GET /admin/me": undefined,
    "GET /admin/songs": undefined,
    "POST /admin/songs": song("x"),
    "GET /admin/songs/[songId]": undefined,
    "PATCH /admin/songs/[songId]": song("x"),
    "POST /admin/songs/[songId]/publish": {},
    "POST /admin/songs/[songId]/archive": {},
    "POST /admin/songs/[songId]/sources": { mode: "native", rightsId: id },
    "PATCH /admin/sources/[sourceId]": { enabled: false },
    "GET /admin/sources/[sourceId]/preview": undefined,
    "POST /admin/sources/[sourceId]/lyrics": { format: "lrc", text: "x" },
    "PATCH /admin/lyrics/[trackId]": { activate: true },
    "POST /admin/uploads": {
      sourceId: id,
      kind: "video",
      mimeType: "video/mp4",
      bytes: 1,
    },
    "POST /admin/uploads/[uploadId]/complete": { durationMs: 1000 },
    "GET /admin/rights": undefined,
    "POST /admin/rights": permission("x"),
    "PATCH /admin/rights/[rightsId]": permission("x"),
    "POST /admin/playlists": { playlistId: "PLabcdefghij" },
    "GET /admin/reports/songs": undefined,
    "GET /admin/reports/usage": undefined,
    "GET /admin/reports/history": undefined,
    "GET /admin/rooms": undefined,
    "POST /admin/rooms/[roomId]/end": {},
    "GET /admin/settings": undefined,
    "PATCH /admin/settings": { songsPerGuest: 3 },
    "POST /admin/imports": { csv: "title,artist,language\nx,x,fil" },
    "POST /admin/imports/[importId]/commit": { publish: true },
  };

  test("every admin endpoint is in this list", () => {
    const found = globSync("src/app/api/v1/admin/**/route.ts").flatMap(
      (file) => {
        const path = file
          .replaceAll("\\", "/")
          .replace("src/app/api/v1", "")
          .replace("/route.ts", "");
        const source = readFileSync(file, "utf8");
        // The wrapper is what checks both steps of signing in.
        expect(source, file).not.toMatch(/\b(apiRoute|publicApiRoute)\b/);
        return [
          ...source.matchAll(
            /export const (GET|POST|PUT|PATCH|DELETE) = adminRoute/g,
          ),
        ].map((match) => `${match[1]} ${path}`);
      },
    );
    expect(found.sort()).toEqual(Object.keys(endpoints).sort());
  });

  test.each([
    ["a visitor", async () => new Person(), "NOT_AUTHENTICATED"],
    ["a guest or host", () => Person.create(), "NOT_AUTHENTICATED"],
    [
      "an admin with only a password",
      () => Person.admin("admin", false),
      "MFA_REQUIRED",
    ],
    ["another account", () => Person.admin(null), "ADMIN_ONLY"],
  ])("%s gets nowhere", { timeout: 60_000 }, async (_, make, code) => {
    const person = await make();
    for (const [endpoint, body] of Object.entries(endpoints)) {
      const [method, path] = endpoint.split(" ") as [string, string];
      const days = path.includes("/reports/")
        ? "?from=2026-01-01&to=2026-01-02"
        : "";
      const answer = await person.call(
        method,
        path.replace(/\[\w+\]/, id) + days,
        body,
      );
      expect(answer.code, endpoint).toBe(code);
    }
  });

  test("an editor may enter, but not from another site", async () => {
    const me = await admin.call<AdminMe>("GET", "/admin/me");
    expect(me.body.data.role).toBe("editor");
    expect(me.body.data.genres.length).toBeGreaterThan(5);
    const forged = await admin.call("POST", "/admin/songs", song("x"), {
      origin: "https://evil.example",
    });
    expect(forged.code).toBe("BAD_ORIGIN");
  });
});

describe("the library", () => {
  test("a song starts as a draft that guests cannot see", async () => {
    const title = word();
    const made = await create(title);
    expect(made).toMatchObject({ status: "draft", canPublish: false });
    expect(await isFound(title)).toBe(false);
    const early = await admin.call("POST", `/admin/songs/${made.id}/publish`);
    expect(early.code).toBe("SONG_NOT_READY");

    const list = await admin.call<AdminSongPage>(
      "GET",
      `/admin/songs?q=${title}`,
    );
    expect(list.body.data.songs.map(({ id }) => id)).toEqual([made.id]);
    const changed = await admin.call<AdminSongDetail>(
      "PATCH",
      `/admin/songs/${made.id}`,
      { ...song(title), artist: "Iba" },
    );
    expect(changed.body.data).toMatchObject({
      artist: "Iba",
      number: made.number,
    });
    expect(changed.body.data.history.map(({ action }) => action)).toEqual([
      "song.update",
      "song.create",
    ]);
  });

  test.each([
    { title: "" },
    { language: "filipino" },
    { genre: "jazz" },
    { year: 20 },
    { extra: 1 },
  ])("refuses %j", async (wrong) => {
    const answer = await admin.call("POST", "/admin/songs", {
      ...song("x"),
      ...wrong,
    });
    expect(answer.code).toBe("INVALID_INPUT");
  });

  test("a native song: music, lyrics, background, preview, publish", async () => {
    const title = word();
    const { id } = await create(title);
    const added = await admin.call<AdminSongDetail>(
      "POST",
      `/admin/songs/${id}/sources`,
      { mode: "native", rightsId: rights.id },
    );
    const sourceId = added.body.data.sources[0]!.id;
    const lyrics = readFileSync(
      "supabase/sample-media/lyrics/walang-uwian.lrc",
      "utf8",
    );
    const send = (text: string) =>
      admin.call<LyricsUpload>("POST", `/admin/sources/${sourceId}/lyrics`, {
        format: "lrc",
        text,
      });
    // The times can only be checked against the music.
    expect((await send(lyrics)).code).toBe("INVALID_INPUT");

    const music = await upload(
      sourceId,
      "instrumental",
      "audio/mpeg",
      sample("d.mp3"),
      40_000,
    );
    expect([music.sent, music.done.code]).toEqual([200, "OK"]);
    await upload(sourceId, "background_image", "image/jpeg", sample("d.jpg"));

    const useless = await send("no times here");
    expect(useless.body.data.song).toBeNull();
    expect(useless.body.data.problems.length).toBeGreaterThan(0);
    const partly = await send(`Pamagat\n${lyrics}`);
    expect(partly.body.data.problems).toEqual([
      { line: 1, message: "This line has no time, so it was left out." },
    ]);
    const [track] = partly.body.data.song!.sources[0]!.lyrics;
    expect(track).toMatchObject({ granularity: "word", isActive: false });
    const chosen = await admin.call<AdminSongDetail>(
      "PATCH",
      `/admin/lyrics/${track!.id}`,
      { activate: true, offsetMs: 100 },
    );
    expect(chosen.body.data.canPublish).toBe(true);

    const preview = await admin.call<PlayableDescriptor>(
      "GET",
      `/admin/sources/${sourceId}/preview`,
    );
    expect(preview.body.data).toMatchObject({
      kind: "native-audio",
      lyricsOffsetMs: 100,
      background: { kind: "image" },
    });
    await admin.call("POST", `/admin/songs/${id}/publish`);
    expect(await isFound(title)).toBe(true);
    await admin.call("POST", `/admin/songs/${id}/archive`);
    expect(await isFound(title)).toBe(false);
  });

  test("a song disappears when its rights end", async () => {
    const title = word();
    const { id } = await create(title);
    const own = (
      await admin.call<Rights>("POST", "/admin/rights", permission("Ends"))
    ).body.data;
    await admin.call("POST", `/admin/songs/${id}/sources`, {
      mode: "embedded_lyrics_video",
      rightsId: own.id,
      videoId: randomUUID().replaceAll("-", "").slice(0, 11),
    });
    await admin.call("POST", `/admin/songs/${id}/publish`);
    expect(await isFound(title)).toBe(true);
    await admin.call(
      "PATCH",
      `/admin/rights/${own.id}`,
      permission("Ends", "2026-01-02"),
    );
    expect(await isFound(title)).toBe(false);
    const late = await admin.call<AdminSongDetail>("GET", `/admin/songs/${id}`);
    expect(late.body.data).toMatchObject({
      status: "published",
      canPublish: false,
    });
  });
});

describe("uploads", () => {
  test("a disguised file is refused and deleted", async () => {
    const { id } = await create();
    const added = await admin.call<AdminSongDetail>(
      "POST",
      `/admin/songs/${id}/sources`,
      { mode: "embedded_lyrics_video", rightsId: rights.id },
    );
    const sourceId = added.body.data.sources[0]!.id;
    const page = Buffer.from("<html><script>alert(1)</script></html>");
    const fake = await upload(sourceId, "video", "video/mp4", page, 5000);
    expect(fake.done.code).toBe("WRONG_FILE");
    // It is gone, so asking again finds nothing.
    const again = await admin.call("POST", fake.path, { durationMs: 5000 });
    expect(again.code).toBe("NOT_FOUND");

    const real = await upload(
      sourceId,
      "video",
      "video/mp4",
      sample("c.mp4"),
      24_000,
    );
    expect(real.done.body.data.canPublish).toBe(true);
  });

  test("an interrupted upload changes nothing", async () => {
    const { id } = await create();
    const added = await admin.call<AdminSongDetail>(
      "POST",
      `/admin/songs/${id}/sources`,
      { mode: "embedded_lyrics_video", rightsId: rights.id },
    );
    const sourceId = added.body.data.sources[0]!.id;
    const begin = (more: object) =>
      admin.call<BeginUpload>("POST", "/admin/uploads", {
        sourceId,
        kind: "video",
        mimeType: "video/mp4",
        bytes: 1000,
        ...more,
      });
    const begun = await begin({});
    const early = await admin.call(
      "POST",
      `/admin/uploads/${begun.body.data.uploadId}/complete`,
      { durationMs: 5000 },
    );
    expect(early.code).toBe("NOT_FOUND");
    const after = await admin.call<AdminSongDetail>(
      "GET",
      `/admin/songs/${id}`,
    );
    expect(after.body.data.sources[0]!.assets).toEqual([]);

    for (const wrong of [
      { mimeType: "text/html" },
      { mimeType: "constructor" },
      { bytes: 51 * 1024 * 1024 },
      { kind: "instrumental", mimeType: "audio/mpeg" },
    ]) {
      expect((await begin(wrong)).code).toBe("INVALID_INPUT");
    }
  });
});

describe("imports", () => {
  const check = (csv: string) =>
    admin.call<ImportCheck>("POST", "/admin/imports", { csv });
  const commit = (importId: string, publish = true) =>
    admin.call<ImportResult>("POST", `/admin/imports/${importId}/commit`, {
      publish,
    });

  test("500 rows: every error first, then all songs, and never twice", async () => {
    const mark = word();
    const row = (n: number, language = "fil") =>
      `${mark} ${n},Koro ${n},${language},folk,1999,no,`;
    const file = (language?: string) =>
      [
        "title,artist,language,genre,year,explicit,youtube",
        ...Array.from({ length: 500 }, (_, n) => row(n, language)),
      ].join("\r\n");

    const wrong = await check(file("filipino"));
    expect(wrong.body.data.importId).toBeNull();
    expect(wrong.body.data.errors).toHaveLength(500);
    const count = async () =>
      (await admin.call<AdminSongPage>("GET", `/admin/songs?q=${mark}`)).body
        .data.songs.length;
    expect(await count()).toBe(0);

    const good = (await check(file())).body.data;
    expect(good).toMatchObject({ total: 500, existing: [], errors: [] });
    expect(await count()).toBe(0);
    // Two people confirming at once add the songs once.
    const both = await Promise.all([
      commit(good.importId!),
      commit(good.importId!),
    ]);
    expect(both.map(({ body }) => body.data.created).sort()).toEqual([0, 500]);

    const again = (await check(file())).body.data;
    expect(again.existing).toHaveLength(500);
    expect((await commit(again.importId!)).body.data.created).toBe(0);
  });
});
