import "server-only";
import { z } from "zod";
import { ApiError, unwrapData } from "@/server/api";
import { getDatabase } from "@/server/supabase";
import type { Song, youtubeSongInput } from "@/shared/contracts/catalog";

const songAnswer = z.object({
  song: z.custom<Song>((value) => typeof value === "object").nullable(),
});
const videoFacts = z.object({
  title: z.string().trim().min(1),
  author_name: z.string().trim().min(1).catch("YouTube"),
});

/**
 * Turns a YouTube video into a song that can be reserved like any other. It is
 * kept out of the songbook, which only the owner fills.
 */
export async function getYouTubeSong({
  userId,
  sessionId,
  videoId,
}: z.output<typeof youtubeSongInput> & { userId: string; sessionId: string }) {
  // Checks the caller first, so that strangers cannot make us call YouTube.
  const known = unwrapData(
    await getDatabase().rpc("find_youtube_song", {
      p_user: userId,
      p_session: sessionId,
      p_video: videoId,
    }),
    songAnswer,
  );
  if (known.song) return { data: known.song };

  const { title, author_name } = await askYouTube(videoId);
  const { song } = unwrapData(
    await getDatabase().rpc("add_youtube_song", {
      p_video: videoId,
      p_title: title,
      p_channel: author_name,
    }),
    songAnswer,
  );
  if (!song) throw new ApiError("VIDEO_UNAVAILABLE");
  return { data: song };
}

/** Public details that need no key. Refuses videos that may not be embedded. */
export async function askYouTube(videoId: string) {
  const video = `https://www.youtube.com/watch?v=${videoId}`;
  let answer: Response;
  try {
    answer = await fetch(
      `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(video)}`,
      { signal: AbortSignal.timeout(5000), cache: "no-store" },
    );
  } catch {
    throw new ApiError("YOUTUBE_UNREACHABLE");
  }
  if (answer.status === 429 || answer.status >= 500) {
    throw new ApiError("YOUTUBE_UNREACHABLE");
  }
  const facts = videoFacts.safeParse(await answer.json().catch(() => null));
  if (!answer.ok || !facts.success) throw new ApiError("VIDEO_UNAVAILABLE");
  return facts.data;
}
