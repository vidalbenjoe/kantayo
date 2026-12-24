import "server-only";
import { z } from "zod";
import { ApiError, unwrapData } from "@/server/api";
import { getDatabase } from "@/server/supabase";
import { canSearchYouTube } from "./youtube-search";
import type {
  CatalogFilters,
  Song,
  songSearchInput,
  SongPage,
} from "@/shared/contracts/catalog";

const pageSize = 30;

const cursorSchema = z.strictObject({
  rank: z.int().min(0).max(1000),
  title: z.string(),
  number: z.int(),
});
const pageSchema = z.object({
  songs: z.array(z.custom<Song>((value) => value !== null)),
  next: cursorSchema.nullable(),
});

export async function searchSongs(
  input: z.output<typeof songSearchInput> & { ipHash: string },
): Promise<{ data: SongPage }> {
  const { songs, next } = unwrapData(
    await getDatabase().rpc("search_songs", {
      p_ip: input.ipHash,
      // The generated types do not know that these may be null.
      p_query: (input.q ?? null) as string,
      p_genre: (input.genre ?? null) as string,
      p_language: (input.language ?? null) as string,
      p_after: input.cursor ? readCursor(input.cursor) : null,
      p_limit: pageSize,
    }),
    pageSchema,
  );
  return { data: { songs, nextCursor: next && writeCursor(next) } };
}

// Cursors look meaningless on purpose, so that nobody builds their own.
const writeCursor = (next: z.output<typeof cursorSchema>) =>
  Buffer.from(JSON.stringify(next)).toString("base64url");

function readCursor(cursor: string) {
  try {
    const text = Buffer.from(cursor, "base64url").toString("utf8");
    return cursorSchema.parse(JSON.parse(text));
  } catch {
    throw new ApiError("INVALID_INPUT");
  }
}

export async function getFilters(): Promise<{ data: CatalogFilters }> {
  const data = unwrapData(
    await getDatabase().rpc("get_catalog_filters"),
    z.custom<Omit<CatalogFilters, "canSearchYouTube">>(
      (value) => value !== null,
    ),
  );
  return { data: { ...data, canSearchYouTube: canSearchYouTube() } };
}
