// @vitest-environment node
import { expect, test, vi } from "vitest";
import type { MediaSource } from "./providers";

vi.mock("server-only", () => ({}));
vi.mock("@/server/env", () => ({
  readServerEnv: () => ({ NEXT_PUBLIC_SUPABASE_URL: "https://x.test" }),
}));
vi.mock("@/server/supabase", () => ({
  getDatabase: () => ({
    storage: {
      from: () => ({
        createSignedUrl: async (path: string) =>
          path === "lost"
            ? { data: null, error: { message: "Object not found" } }
            : { data: { signedUrl: `signed/${path}` }, error: null },
      }),
    },
  }),
}));

const asset = (kind: string, path: string, mimeType: string) => ({
  kind,
  path,
  mimeType,
  bucket: "media",
});
const native: MediaSource = {
  provider: "storage",
  mode: "native",
  externalRef: null,
  durationMs: 60_000,
  assets: [
    asset("instrumental", "music", "audio/mpeg"),
    asset("background_image", "picture", "image/jpeg"),
  ],
  lyrics: {
    offsetMs: -200,
    document: {
      version: 1,
      granularity: "line",
      lines: [{ startMs: 0, endMs: 1000, text: "Isa" }],
    },
  },
};
const resolve = async (change: Partial<MediaSource>) =>
  (await import("./providers")).resolveMedia({ ...native, ...change });

test("a native song brings its lyrics, correction and background", async () => {
  expect(await resolve({})).toEqual({
    kind: "native-audio",
    url: "signed/music",
    mimeType: "audio/mpeg",
    lyrics: native.lyrics!.document,
    lyricsOffsetMs: -200,
    background: { kind: "image", url: "signed/picture" },
  });
});

test("a background that is lost is left out", async () => {
  const assets = [
    native.assets[0]!,
    asset("background_video", "lost", "video/mp4"),
  ];
  expect(await resolve({ assets })).toMatchObject({ background: null });
});

// "Unavailable" makes the queue go on. Any other error would be tried for ever.
test.each<[string, Partial<MediaSource>]>([
  ["damaged lyrics", { lyrics: { offsetMs: 0, document: { lines: [] } } }],
  ["no lyrics", { lyrics: null }],
  ["no music", { assets: [] }],
])("a song with %s is unavailable", async (_, change) => {
  await expect(resolve(change)).rejects.toMatchObject({
    code: "SONG_UNAVAILABLE",
  });
});

test("a video never gets lyrics, whatever is stored with it", async () => {
  const video = await resolve({
    mode: "embedded_lyrics_video",
    assets: [asset("video", "film", "video/mp4")],
  });
  expect(video).toEqual({
    kind: "file-video",
    url: "signed/film",
    mimeType: "video/mp4",
  });
});
