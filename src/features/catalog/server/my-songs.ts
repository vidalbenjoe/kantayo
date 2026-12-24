import "server-only";
import { z } from "zod";
import { unwrapData } from "@/server/api";
import { getDatabase } from "@/server/supabase";
import type { MySongs } from "@/shared/contracts/catalog";

const mySongs = z.custom<MySongs>((value) => value !== null);

export async function getFavorites(userId: string) {
  const answer = await getDatabase().rpc("list_favorites", { p_user: userId });
  return { data: unwrapData(answer, mySongs) };
}

export async function getRecentSongs(userId: string) {
  const answer = await getDatabase().rpc("list_recent_songs", {
    p_user: userId,
  });
  return { data: unwrapData(answer, mySongs) };
}

export async function setFavorite(
  userId: string,
  songId: string,
  saved: boolean,
) {
  const answer = await getDatabase().rpc("set_favorite", {
    p_user: userId,
    p_song: songId,
    p_saved: saved,
  });
  return { data: unwrapData(answer, z.object({})) };
}
