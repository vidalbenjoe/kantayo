import "server-only";
import { z } from "zod";
import { ApiError } from "@/server/api";
import { readServerEnv } from "@/server/env";
import { getDatabase } from "@/server/supabase";
import { lyricsDocument } from "@/shared/contracts/lyrics";
import type { PlayableDescriptor } from "@/shared/contracts/player";

/** What the database says about the source of the current song. */
export const mediaSource = z.object({
  provider: z.string(),
  mode: z.enum(["embedded_lyrics_video", "native"]),
  externalRef: z.string().nullable(),
  durationMs: z.int().nullable(),
  assets: z.array(
    z.object({
      kind: z.string(),
      bucket: z.string(),
      path: z.string(),
      mimeType: z.string(),
    }),
  ),
  // Checked separately: one bad document must skip its song, not stop the room.
  lyrics: z.object({ document: z.unknown(), offsetMs: z.int() }).nullable(),
});
export type MediaSource = z.output<typeof mediaSource>;

type Provider = (source: MediaSource) => Promise<PlayableDescriptor>;

/** Long enough for the song with pauses, short enough to be no use later. */
const extraSeconds = 30 * 60;

const providers: Record<string, Provider> = {
  async storage(source) {
    const sign = async (kind: string) => {
      const asset = source.assets.find((one) => one.kind === kind);
      if (!asset) return null;
      const { data, error } = await getDatabase()
        .storage.from(asset.bucket)
        .createSignedUrl(
          asset.path,
          Math.ceil((source.durationMs ?? 0) / 1000) + extraSeconds,
        );
      if (error) throw new Error(`Storage: ${error.message}`);
      return { url: toPublicUrl(data.signedUrl), mimeType: asset.mimeType };
    };

    if (source.mode === "embedded_lyrics_video") {
      const video = await sign("video");
      if (!video) throw new ApiError("SONG_UNAVAILABLE");
      return { kind: "file-video", ...video };
    }

    const lyrics = lyricsDocument.safeParse(source.lyrics?.document);
    // A missing background is no reason to skip a song.
    const [music, film, picture] = await Promise.all([
      sign("instrumental"),
      sign("background_video").catch(() => null),
      sign("background_image").catch(() => null),
    ]);
    if (!music || !source.lyrics || !lyrics.success) {
      throw new ApiError("SONG_UNAVAILABLE");
    }
    return {
      kind: "native-audio",
      ...music,
      lyrics: lyrics.data,
      lyricsOffsetMs: source.lyrics.offsetMs,
      background: film
        ? { kind: "video", url: film.url }
        : picture
          ? { kind: "image", url: picture.url }
          : null,
    };
  },

  // Reached only while the "youtube_enabled" setting is on. See ADR-0016.
  async youtube({ externalRef }) {
    if (!externalRef) throw new Error("YouTube source without a video");
    return { kind: "youtube", videoId: externalRef };
  },
};

export async function resolveMedia(source: MediaSource) {
  const provider = providers[source.provider];
  if (!provider) throw new Error(`Unknown provider ${source.provider}`);
  return provider(source);
}

/**
 * In local development the TV cannot reach Supabase itself, so the app passes
 * the media on. Elsewhere the TV loads it straight from storage.
 */
export function toPublicUrl(signedUrl: string) {
  const env = readServerEnv();
  return env.NEXT_PUBLIC_SUPABASE_URL.startsWith("/")
    ? signedUrl.replace(env.SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_URL)
    : signedUrl;
}
