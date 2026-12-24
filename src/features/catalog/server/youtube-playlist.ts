import "server-only";
import { z } from "zod";
import { ApiError } from "@/server/api";
import { readServerEnv } from "@/server/env";
import { callGoogle, NotOnYouTube, plain } from "./youtube-search";

const pageSize = 50;
/** More is hard to check by hand in one go. */
const longest = 200;

const playlistPage = z.object({
  nextPageToken: z.string().optional(),
  items: z.array(
    z.object({
      snippet: z.object({
        title: z.string(),
        resourceId: z.object({ videoId: z.string() }),
        videoOwnerChannelTitle: z.string().optional(),
      }),
    }),
  ),
});
const videoStates = z.object({
  items: z.array(
    z.object({ id: z.string(), status: z.object({ embeddable: z.boolean() }) }),
  ),
});

export type PlaylistVideo = { videoId: string; title: string; channel: string };

/**
 * The videos of a public playlist that may play in Kantayo. Reading a playlist
 * costs Google's general allowance, not the 100 searches a day.
 */
export async function readPlaylist(playlistId: string) {
  const key = readServerEnv().YOUTUBE_API_KEY;
  if (!key) throw new ApiError("YOUTUBE_KEY_MISSING");
  const found = new Map<string, PlaylistVideo>();
  let total = 0;
  let pageToken: string | undefined;
  try {
    do {
      const page = await callGoogle(
        "playlistItems",
        {
          part: "snippet",
          playlistId,
          maxResults: String(pageSize),
          ...(pageToken ? { pageToken } : {}),
        },
        key,
        playlistPage,
      );
      for (const { snippet } of page.items) {
        total++;
        found.set(snippet.resourceId.videoId, {
          videoId: snippet.resourceId.videoId,
          title: plain(snippet.title),
          channel: plain(snippet.videoOwnerChannelTitle ?? ""),
        });
      }
      pageToken = page.nextPageToken;
    } while (pageToken && total < longest);
  } catch (error) {
    if (error instanceof NotOnYouTube) {
      throw new ApiError("PLAYLIST_NOT_FOUND");
    }
    throw error;
  }

  // Deleted and private videos have no state, so they drop out here as well.
  const ids = [...found.keys()];
  const playable = new Set<string>();
  for (let at = 0; at < ids.length; at += pageSize) {
    const { items } = await callGoogle(
      "videos",
      { part: "status", id: ids.slice(at, at + pageSize).join(",") },
      key,
      videoStates,
    );
    for (const { id, status } of items) {
      if (status.embeddable) playable.add(id);
    }
  }
  return {
    videos: ids.filter((id) => playable.has(id)).map((id) => found.get(id)!),
    unplayable: ids.length - playable.size,
    isCut: Boolean(pageToken),
  };
}
