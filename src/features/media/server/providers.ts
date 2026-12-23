import "server-only";
import { readServerEnv } from "@/server/env";
import { getDatabase } from "@/server/supabase";
import type { PlayableDescriptor } from "@/shared/contracts/player";

export type MediaSource = {
  provider: string;
  externalRef: string | null;
  durationMs: number;
  bucket: string | null;
  path: string | null;
  mimeType: string | null;
};

type Provider = (source: MediaSource) => Promise<PlayableDescriptor>;

/** Long enough for the song with pauses, short enough to be no use later. */
const extraSeconds = 30 * 60;

const providers: Record<string, Provider> = {
  async storage({ bucket, path, mimeType, durationMs }) {
    if (!bucket || !path || !mimeType) throw new Error("Media without a file");
    const { data, error } = await getDatabase()
      .storage.from(bucket)
      .createSignedUrl(path, Math.ceil(durationMs / 1000) + extraSeconds);
    if (error) throw new Error(`Storage: ${error.message}`);
    return { kind: "file-video", url: toPublicUrl(data.signedUrl), mimeType };
  },

  // Reached only while the "youtube_enabled" setting is on. See ADR-0006.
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
function toPublicUrl(signedUrl: string) {
  const env = readServerEnv();
  return env.NEXT_PUBLIC_SUPABASE_URL.startsWith("/")
    ? signedUrl.replace(env.SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_URL)
    : signedUrl;
}
