import "server-only";
import { z } from "zod";
import { readPlaylist, videoIdIn } from "@/features/catalog/index.server";
import { parseLyrics } from "@/features/lyrics/index.server";
import {
  createUploadUrl,
  inspectUpload,
  mediaSource,
  removeFile,
  resolveMedia,
} from "@/features/media/index.server";
import { ApiError, unwrapData } from "@/server/api";
import { getDatabase } from "@/server/supabase";
import {
  uploadTypes,
  type addSourceInput,
  type AdminMe,
  type AdminSong,
  type AdminSongDetail,
  type AdminSongInput,
  type AdminSongPage,
  type adminSongsQuery,
  type BeginUpload,
  type beginUploadInput,
  type finishUploadInput,
  type ImportCheck,
  type ImportResult,
  type lyricsUploadInput,
  type LyricsUpload,
  type Playlist,
  type Rights,
  type RightsInput,
  type updateLyricsInput,
  type updateSourceInput,
} from "@/shared/contracts/admin";
import { readImport } from "../domain/csv";

// The database checks for every call that the actor is an admin, and writes the
// change to the audit log. These functions only prepare and pass on.

const as = <T>() => z.custom<T>((value) => value !== null);
const detail = as<AdminSongDetail>();
const pageSize = 50;

export async function getMe(actor: string) {
  const answer = await getDatabase().rpc("admin_me", { p_actor: actor });
  return { data: unwrapData(answer, as<AdminMe>()) };
}

// ----------------------------------------------------------------------- songs

const cursorSchema = z.strictObject({ title: z.string(), number: z.int() });

export async function listSongs(
  actor: string,
  { q, status, cursor }: z.output<typeof adminSongsQuery>,
): Promise<{ data: AdminSongPage }> {
  const answer = await getDatabase().rpc("admin_list_songs", {
    p_actor: actor,
    // The generated types do not know that these may be null.
    p_query: (q ?? null) as string,
    p_status: (status ?? null) as string,
    p_after: cursor ? readCursor(cursor) : null,
    p_limit: pageSize,
  });
  const { songs, next } = unwrapData(
    answer,
    z.object({
      songs: z.array(as<AdminSong>()),
      next: cursorSchema.nullable(),
    }),
  );
  return {
    data: {
      songs,
      nextCursor:
        next && Buffer.from(JSON.stringify(next)).toString("base64url"),
    },
  };
}

function readCursor(cursor: string) {
  try {
    return cursorSchema.parse(
      JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")),
    );
  } catch {
    throw new ApiError("INVALID_INPUT");
  }
}

export async function getSong(actor: string, songId: string) {
  const answer = await getDatabase().rpc("admin_get_song", {
    p_actor: actor,
    p_song: songId,
  });
  return { data: unwrapData(answer, detail) };
}

export async function saveSong(
  actor: string,
  songId: string | null,
  song: AdminSongInput,
) {
  const answer = await getDatabase().rpc("admin_save_song", {
    p_actor: actor,
    p_song: songId as string,
    p_data: song,
  });
  return { data: unwrapData(answer, detail) };
}

export async function setSongStatus(
  actor: string,
  songId: string,
  status: "published" | "archived",
) {
  const answer = await getDatabase().rpc("admin_set_song_status", {
    p_actor: actor,
    p_song: songId,
    p_status: status,
  });
  return { data: unwrapData(answer, detail) };
}

// ---------------------------------------------------------------------- rights

export async function listRights(actor: string) {
  const answer = await getDatabase().rpc("admin_list_rights", {
    p_actor: actor,
  });
  return { data: unwrapData(answer, as<{ rights: Rights[] }>()) };
}

export async function saveRights(
  actor: string,
  rightsId: string | null,
  rights: RightsInput,
) {
  const answer = await getDatabase().rpc("admin_save_rights", {
    p_actor: actor,
    p_rights: rightsId as string,
    p_data: rights,
  });
  return { data: unwrapData(answer, as<Rights>()) };
}

// --------------------------------------------------------------------- sources

export async function addSource(
  actor: string,
  songId: string,
  source: z.output<typeof addSourceInput>,
) {
  const answer = await getDatabase().rpc("admin_add_source", {
    p_actor: actor,
    p_song: songId,
    p_data: source,
  });
  return { data: unwrapData(answer, detail) };
}

export async function updateSource(
  actor: string,
  sourceId: string,
  changes: z.output<typeof updateSourceInput>,
) {
  const answer = await getDatabase().rpc("admin_update_source", {
    p_actor: actor,
    p_source: sourceId,
    p_data: changes,
  });
  return { data: unwrapData(answer, detail) };
}

async function getSource(actor: string, sourceId: string) {
  const answer = await getDatabase().rpc("admin_get_source", {
    p_actor: actor,
    p_source: sourceId,
  });
  return unwrapData(answer, mediaSource);
}

/** The same description that a TV would receive. */
export async function previewSource(actor: string, sourceId: string) {
  return { data: await resolveMedia(await getSource(actor, sourceId)) };
}

/** Files of uploads that were never finished. The next upload clears them away. */
async function removeStaleUploads(actor: string) {
  const { paths } = unwrapData(
    await getDatabase().rpc("admin_take_stale_uploads", { p_actor: actor }),
    z.object({ paths: z.array(z.string()) }),
  );
  await Promise.all(paths.map(removeFile));
}

export async function beginUpload(
  actor: string,
  { sourceId, kind, mimeType }: z.output<typeof beginUploadInput>,
): Promise<{ data: BeginUpload }> {
  await removeStaleUploads(actor);
  const extensions: Record<string, string> = uploadTypes[kind];
  const answer = await getDatabase().rpc("admin_begin_upload", {
    p_actor: actor,
    p_source: sourceId,
    p_kind: kind,
    p_mime: mimeType,
    p_extension: extensions[mimeType]!,
  });
  const { uploadId, path } = unwrapData(
    answer,
    z.object({ uploadId: z.uuid(), path: z.string() }),
  );
  return { data: { uploadId, url: await createUploadUrl(path) } };
}

export async function finishUpload(
  actor: string,
  uploadId: string,
  { durationMs }: z.output<typeof finishUploadInput>,
) {
  const database = getDatabase();
  const { path, mimeType } = unwrapData(
    await database.rpc("admin_get_upload", {
      p_actor: actor,
      p_upload: uploadId,
    }),
    z.object({ path: z.string(), mimeType: z.string() }),
  );
  const bytes = await inspectUpload(path, mimeType);
  const { song, replaced } = unwrapData(
    await database.rpc("admin_finish_upload", {
      p_actor: actor,
      p_upload: uploadId,
      p_bytes: bytes,
      p_duration_ms: durationMs as number,
    }),
    z.object({ song: detail, replaced: z.string().nullable() }),
  );
  if (replaced) await removeFile(replaced);
  return { data: song };
}

// ---------------------------------------------------------------------- lyrics

export async function addLyrics(
  actor: string,
  sourceId: string,
  { format, text }: z.output<typeof lyricsUploadInput>,
): Promise<{ data: LyricsUpload }> {
  const { durationMs } = await getSource(actor, sourceId);
  // Times can be checked only against the music, so that comes first.
  if (durationMs === null) throw new ApiError("INVALID_INPUT");
  const { document, problems, suggestions } = parseLyrics(
    format,
    text,
    durationMs,
  );
  if (!document) return { data: { song: null, problems, suggestions } };
  const answer = await getDatabase().rpc("admin_add_lyrics", {
    p_actor: actor,
    p_source: sourceId,
    p_format: format,
    // The database cannot store this character, and no lyrics need it.
    p_text: text.replaceAll("\0", ""),
    p_document: document,
  });
  return {
    data: { song: unwrapData(answer, detail), problems, suggestions },
  };
}

export async function updateLyrics(
  actor: string,
  trackId: string,
  { activate, offsetMs }: z.output<typeof updateLyricsInput>,
) {
  const answer = await getDatabase().rpc("admin_update_lyrics", {
    p_actor: actor,
    p_track: trackId,
    p_activate: activate ?? false,
    p_offset_ms: (offsetMs ?? null) as number,
  });
  return { data: unwrapData(answer, detail) };
}

// --------------------------------------------------------------------- imports

/** What is in a playlist. Adding its songs goes through the import below. */
export async function getPlaylist(
  actor: string,
  playlistId: string,
): Promise<{ data: Playlist }> {
  // Refuses everybody else before Google is asked.
  await getMe(actor);
  return { data: await readPlaylist(playlistId) };
}

/** Checks a whole file. Songs are added only when it is confirmed. */
export async function checkImport(
  actor: string,
  csv: string,
): Promise<{ data: ImportCheck }> {
  const { data: me } = await getMe(actor);
  const { rows, errors } = readImport(
    csv,
    me.genres.map(({ slug }) => slug),
    videoIdIn,
  );
  if (errors.length) {
    return {
      data: { importId: null, total: rows.length, existing: [], errors },
    };
  }
  const answer = await getDatabase().rpc("admin_start_import", {
    p_actor: actor,
    p_rows: rows,
  });
  const { importId, existing } = unwrapData(
    answer,
    z.object({ importId: z.uuid(), existing: z.array(z.int()) }),
  );
  return { data: { importId, total: rows.length, existing, errors: [] } };
}

export async function commitImport(
  actor: string,
  importId: string,
  publish: boolean,
) {
  const answer = await getDatabase().rpc("admin_commit_import", {
    p_actor: actor,
    p_import: importId,
    p_publish: publish,
  });
  return { data: unwrapData(answer, as<ImportResult>()) };
}
