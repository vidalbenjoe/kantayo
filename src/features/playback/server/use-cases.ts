import "server-only";
import { z } from "zod";
import { unwrap, unwrapData } from "@/server/api";
import { getDatabase } from "@/server/supabase";
import type {
  claimPlayerInput,
  controlInput,
  playerMediaQuery,
  reportInput,
} from "@/shared/contracts/player";
import type { advanceInput } from "@/shared/contracts/queue";
import { resolveMedia } from "@/features/media/index.server";

type Caller = { userId: string; sessionId: string };

/** Ends the current song and starts the next, at most once per playback. */
export async function advance(input: z.output<typeof advanceInput> & Caller) {
  return unwrap(
    await getDatabase().rpc("cmd_advance", {
      p_user: input.userId,
      p_command: input.commandId,
      p_session: input.sessionId,
      p_reason: input.reason,
      // The generated types do not know that these may be null.
      p_expected: input.expectedPlaybackId as string,
      p_played_ms: (input.playedMs ?? null) as number,
      p_lease: (input.leaseId ?? null) as string,
    }),
    z.object({ changed: z.boolean(), playbackId: z.uuid().nullable() }),
  );
}

/** Makes one browser tab the only screen that plays. */
export async function claimPlayer(
  input: z.output<typeof claimPlayerInput> & Caller,
) {
  return unwrap(
    await getDatabase().rpc("cmd_claim_player", {
      p_user: input.userId,
      p_command: input.commandId,
      p_session: input.sessionId,
      p_lease: input.leaseId,
      p_takeover: input.takeover,
    }),
    z.object({ granted: z.boolean(), epoch: z.int() }),
  );
}

export async function reportPlayback(
  input: z.output<typeof reportInput> & Caller,
) {
  return unwrap(
    await getDatabase().rpc("report_playback", {
      p_user: input.userId,
      p_session: input.sessionId,
      p_lease: input.leaseId,
      p_playback: input.playbackId as string,
      p_status: input.status,
      p_position_ms: input.positionMs,
    }),
    z.object({}).transform(() => ({})),
  );
}

export async function controlPlayback(
  input: z.output<typeof controlInput> & Caller,
) {
  const value =
    input.action === "seek"
      ? input.positionMs
      : input.action === "setVolume"
        ? input.volume
        : null;
  return unwrap(
    await getDatabase().rpc("cmd_control_playback", {
      p_user: input.userId,
      p_command: input.commandId,
      p_session: input.sessionId,
      p_playback: ("playbackId" in input ? input.playbackId : null) as string,
      p_action: input.action,
      p_value: value as number,
    }),
    z.object({ changed: z.boolean() }),
  );
}

/** Where the current song can be played from, for the screen that plays it. */
export async function getPlayerMedia(
  input: z.output<typeof playerMediaQuery> & Caller,
) {
  const source = unwrapData(
    await getDatabase().rpc("get_player_media", {
      p_user: input.userId,
      p_session: input.sessionId,
      p_lease: input.leaseId,
      p_playback: input.playbackId,
    }),
    z.object({
      provider: z.string(),
      externalRef: z.string().nullable(),
      durationMs: z.int(),
      bucket: z.string().nullable(),
      path: z.string().nullable(),
      mimeType: z.string().nullable(),
    }),
  );
  return { data: await resolveMedia(source) };
}
