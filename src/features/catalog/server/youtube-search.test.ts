// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { askGoogle, searchYouTube } from "./youtube-search";

const { rpc, env } = vi.hoisted(() => ({
  rpc: vi.fn(),
  env: { YOUTUBE_API_KEY: "secret-key" as string | undefined },
}));
vi.mock("server-only", () => ({}));
vi.mock("@/server/env", () => ({ readServerEnv: () => env }));
vi.mock("@/server/supabase", () => ({ getDatabase: () => ({ rpc }) }));
vi.mock("@/server/api", () => ({
  ApiError: class extends Error {
    constructor(readonly code: string) {
      super(code);
    }
  },
  unwrapData: (answer: unknown) => answer,
}));

const google = (status: number, body: unknown) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json(body, { status })),
  );
const refusal = (reason: string) => ({ error: { errors: [{ reason }] } });
const video = (videoId: string, title: string) => ({
  id: { videoId },
  snippet: { title, channelTitle: "Koro &amp; Co" },
});
const ask = { userId: "u", sessionId: "s", q: "ulan" };

beforeEach(() => {
  env.YOUTUBE_API_KEY = "secret-key";
  rpc.mockReset().mockImplementation(async (name: string) => ({
    songs: name === "save_youtube_search" ? [{ id: "1" }] : null,
  }));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllGlobals());

test("asks for karaoke videos that may play here, and keeps the key out of the address", async () => {
  google(200, {
    items: [video("M7lc1UVf-VE", "Puso&#39;t &quot;Diwa&quot; &amp;lt;b&gt;")],
  });
  expect(await searchYouTube(ask)).toEqual({ data: { songs: [{ id: "1" }] } });
  const [address, options] = vi.mocked(fetch).mock.calls[0]!;
  const { searchParams } = new URL(address as string);
  expect(Object.fromEntries(searchParams)).toMatchObject({
    q: "ulan karaoke",
    type: "video",
    videoEmbeddable: "true",
  });
  expect(address).not.toContain("secret-key");
  expect(options!.headers).toEqual({ "X-Goog-Api-Key": "secret-key" });
  expect(rpc).toHaveBeenLastCalledWith("save_youtube_search", {
    p_query: "ulan karaoke",
    p_videos: [
      {
        videoId: "M7lc1UVf-VE",
        title: 'Puso\'t "Diwa" &lt;b>',
        channel: "Koro & Co",
      },
    ],
  });
});

test("does not say karaoke twice, and does not ask when results are saved", async () => {
  google(200, { items: [] });
  rpc.mockResolvedValue({ songs: [] });
  await searchYouTube({ ...ask, q: "Ulan VIDEOKE" });
  expect(rpc.mock.calls[0]![1]).toMatchObject({ p_query: "Ulan VIDEOKE" });
  expect(fetch).not.toHaveBeenCalled();
});

test("when Google's day is over, remembers it for everyone", async () => {
  google(403, refusal("quotaExceeded"));
  await expect(searchYouTube(ask)).rejects.toMatchObject({
    code: "YOUTUBE_SEARCH_LIMIT",
  });
  expect(rpc).toHaveBeenLastCalledWith("end_youtube_search_day");
});

test("a key that does not work is logged without the key or the words", async () => {
  google(400, refusal("badRequest"));
  await expect(searchYouTube(ask)).rejects.toMatchObject({
    code: "YOUTUBE_UNREACHABLE",
  });
  expect(vi.mocked(console.error).mock.calls).toEqual([
    ["YouTube search failed: 400 badRequest"],
  ]);
});

test("without a key there is no search", async () => {
  env.YOUTUBE_API_KEY = "";
  await expect(searchYouTube(ask)).rejects.toMatchObject({
    code: "YOUTUBE_OFF",
  });
});

test.each([{}, { items: [{ id: {} }] }, null])(
  "an answer like %j is treated as no answer",
  async (body) => {
    google(200, body);
    await expect(askGoogle("x", "k")).rejects.toMatchObject({
      code: "YOUTUBE_UNREACHABLE",
    });
  },
);
