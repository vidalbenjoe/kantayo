import "server-only";
import { z } from "zod";
import { ApiError, unwrapData } from "@/server/api";
import { readServerEnv } from "@/server/env";
import { getDatabase } from "@/server/supabase";
import type { Song, youtubeSearchInput } from "@/shared/contracts/catalog";

const results = 15;
const songsAnswer = z.object({
  songs: z.array(z.custom<Song>((value) => value !== null)).nullable(),
});
const googleAnswer = z.object({
  items: z.array(
    z.object({
      id: z.object({ videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/) }),
      snippet: z.object({ title: z.string(), channelTitle: z.string() }),
    }),
  ),
});
const googleProblem = z.object({
  error: z.object({ errors: z.array(z.object({ reason: z.string() })) }),
});

export const canSearchYouTube = () => Boolean(readServerEnv().YOUTUBE_API_KEY);

/** Karaoke videos on YouTube, as songs that can be reserved like any other. */
export async function searchYouTube({
  userId,
  sessionId,
  q,
}: z.output<typeof youtubeSearchInput> & {
  userId: string;
  sessionId: string;
}): Promise<{ data: { songs: Song[] } }> {
  const query = /karaoke|videoke/i.test(q) ? q : `${q} karaoke`;
  const database = getDatabase();
  const saved = unwrapData(
    await database.rpc("begin_youtube_search", {
      p_user: userId,
      p_session: sessionId,
      p_query: query,
    }),
    songsAnswer,
  );
  if (saved.songs) return { data: { songs: saved.songs } };

  const key = readServerEnv().YOUTUBE_API_KEY;
  if (!key) throw new ApiError("YOUTUBE_OFF");
  let videos;
  try {
    videos = await askGoogle(query, key);
  } catch (error) {
    if (error instanceof ApiError && error.code === "YOUTUBE_SEARCH_LIMIT") {
      await database.rpc("end_youtube_search_day");
    }
    throw error;
  }
  const { songs } = unwrapData(
    await database.rpc("save_youtube_search", {
      p_query: query,
      p_videos: videos,
    }),
    songsAnswer,
  );
  return { data: { songs: songs ?? [] } };
}

export async function askGoogle(query: string, key: string) {
  const { items } = await callGoogle(
    "search",
    {
      part: "snippet",
      type: "video",
      // Only videos that may play in other apps
      videoEmbeddable: "true",
      videoSyndicated: "true",
      safeSearch: "moderate",
      regionCode: "PH",
      maxResults: String(results),
      q: query,
    },
    key,
    googleAnswer,
  );
  return items.map(({ id, snippet }) => ({
    videoId: id.videoId,
    title: plain(snippet.title) || "YouTube video",
    channel: plain(snippet.channelTitle) || "YouTube",
  }));
}

/** An id that cannot exist, and a private playlist. Google sends 400 and 403. */
const notThere = ["invalid", "playlistItemsNotAccessible"];

/** Google's plain "no" to one request, as opposed to trouble with all of them. */
export class NotOnYouTube extends Error {}

export async function callGoogle<T extends z.ZodType>(
  resource: string,
  parameters: Record<string, string>,
  key: string,
  schema: T,
): Promise<z.output<T>> {
  let answer: Response;
  try {
    answer = await fetch(
      `https://www.googleapis.com/youtube/v3/${resource}?${new URLSearchParams(parameters)}`,
      {
        // Not in the address, where logs would keep it
        headers: { "X-Goog-Api-Key": key },
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      },
    );
  } catch {
    throw new ApiError("YOUTUBE_UNREACHABLE");
  }
  const body: unknown = await answer.json().catch(() => null);
  if (!answer.ok) {
    const problem = googleProblem.safeParse(body);
    const reason = problem.data?.error.errors[0]?.reason ?? "unknown";
    if (["quotaExceeded", "dailyLimitExceeded"].includes(reason)) {
      throw new ApiError("YOUTUBE_SEARCH_LIMIT");
    }
    if (answer.status === 404 || notThere.includes(reason)) {
      throw new NotOnYouTube();
    }
    // Most likely the key: wrong, restricted, or without the YouTube API.
    console.error(`YouTube ${resource} failed: ${answer.status} ${reason}`);
    throw new ApiError("YOUTUBE_UNREACHABLE");
  }
  const { data } = schema.safeParse(body);
  if (!data) throw new ApiError("YOUTUBE_UNREACHABLE");
  return data;
}

const signs: Record<string, string> = {
  "&amp;": "&",
  "&quot;": '"',
  "&#39;": "'",
  "&lt;": "<",
  "&gt;": ">",
};
/** Google sends titles written for HTML. We always show them as text. */
export const plain = (text: string) =>
  text.replace(/&(?:amp|quot|#39|lt|gt);/g, (sign) => signs[sign]!).trim();
