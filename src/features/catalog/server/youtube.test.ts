// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";
import { askYouTube } from "./youtube";

vi.mock("server-only", () => ({}));
vi.mock("@/server/supabase", () => ({}));
vi.mock("@/server/api", () => ({
  ApiError: class extends Error {
    constructor(readonly code: string) {
      super(code);
    }
  },
}));
const answer = (reply: () => Promise<Response>) =>
  vi.stubGlobal("fetch", vi.fn(reply));
afterEach(() => vi.unstubAllGlobals());

test("reads the title and channel", async () => {
  answer(async () => Response.json({ title: " Awit ", author_name: "Koro" }));
  expect(await askYouTube("M7lc1UVf-VE")).toEqual({
    title: "Awit",
    author_name: "Koro",
  });
  expect(vi.mocked(fetch).mock.calls[0]![0]).toBe(
    "https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DM7lc1UVf-VE",
  );
});

test.each<[string, string, () => Promise<Response>]>([
  [
    "embedding is not allowed",
    "VIDEO_UNAVAILABLE",
    async () => new Response("Unauthorized", { status: 401 }),
  ],
  [
    "it is private",
    "VIDEO_UNAVAILABLE",
    async () => new Response("Forbidden", { status: 403 }),
  ],
  [
    "it does not exist",
    "VIDEO_UNAVAILABLE",
    async () => new Response("Bad Request", { status: 400 }),
  ],
  [
    "the answer makes no sense",
    "VIDEO_UNAVAILABLE",
    async () => Response.json({}),
  ],
  [
    "YouTube is in trouble",
    "YOUTUBE_UNREACHABLE",
    async () => new Response("", { status: 503 }),
  ],
  [
    "YouTube wants fewer requests",
    "YOUTUBE_UNREACHABLE",
    async () => new Response("", { status: 429 }),
  ],
  [
    "there is no connection",
    "YOUTUBE_UNREACHABLE",
    async () => Promise.reject(new TypeError("fetch failed")),
  ],
])("when %s, says %s", async (_, code, reply) => {
  answer(reply);
  await expect(askYouTube("M7lc1UVf-VE")).rejects.toMatchObject({ code });
});
