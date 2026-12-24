// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readPlaylist } from "./youtube-playlist";

const { env } = vi.hoisted(() => ({ env: { YOUTUBE_API_KEY: "secret-key" } }));
vi.mock("server-only", () => ({}));
vi.mock("@/server/env", () => ({ readServerEnv: () => env }));
vi.mock("@/server/supabase", () => ({}));
vi.mock("@/server/api", () => ({
  ApiError: class extends Error {
    constructor(readonly code: string) {
      super(code);
    }
  },
}));

const id = (n: number) => `video${String(n).padStart(6, "0")}`;
/** A playlist of this length, in which every tenth video may not be embedded. */
function google(length: number) {
  const calls: URL[] = [];
  vi.stubGlobal("fetch", async (address: string) => {
    const url = new URL(address);
    calls.push(url);
    if (url.pathname.endsWith("/videos")) {
      const ids = url.searchParams.get("id")!.split(",");
      return Response.json({
        items: ids.map((one) => ({
          id: one,
          status: { embeddable: !one.endsWith("0") },
        })),
      });
    }
    const from = Number(url.searchParams.get("pageToken") ?? 0);
    const to = Math.min(length, from + 50);
    return Response.json({
      ...(to < length ? { nextPageToken: String(to) } : {}),
      items: Array.from({ length: to - from }, (_, n) => ({
        snippet: {
          title: `Song ${from + n} &amp; more`,
          resourceId: { videoId: id(from + n) },
          videoOwnerChannelTitle: "Koro",
        },
      })),
    });
  });
  return calls;
}
beforeEach(() => {
  env.YOUTUBE_API_KEY = "secret-key";
});
afterEach(() => vi.unstubAllGlobals());

test("reads all pages, and leaves out what may not play here", async () => {
  const calls = google(120);
  const { videos, unplayable, isCut } = await readPlaylist("PLx");
  expect([videos.length, unplayable, isCut]).toEqual([108, 12, false]);
  expect(videos[0]).toEqual({
    videoId: id(1),
    title: "Song 1 & more",
    channel: "Koro",
  });
  expect(calls).toHaveLength(6);
  expect(calls.join(" ")).not.toContain("secret-key");
});

test("stops after 200 videos, and says so", async () => {
  google(500);
  const { videos, unplayable, isCut } = await readPlaylist("PLx");
  expect([videos.length + unplayable, isCut]).toEqual([200, true]);
});

test("an empty playlist is not a problem", async () => {
  const calls = google(0);
  expect((await readPlaylist("PLx")).videos).toEqual([]);
  expect(calls).toHaveLength(1);
});

test.each([
  [404, "playlistNotFound"],
  [400, "invalid"],
  [403, "playlistItemsNotAccessible"],
])("%i %s means that the playlist cannot be read", async (status, reason) => {
  vi.stubGlobal("fetch", async () =>
    Response.json({ error: { errors: [{ reason }] } }, { status }),
  );
  await expect(readPlaylist("PLx")).rejects.toMatchObject({
    code: "PLAYLIST_NOT_FOUND",
  });
});

test("a missing key is explained", async () => {
  env.YOUTUBE_API_KEY = "";
  await expect(readPlaylist("PLx")).rejects.toMatchObject({
    code: "YOUTUBE_KEY_MISSING",
  });
});
