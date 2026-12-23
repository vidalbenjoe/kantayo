import "server-only";
import { z } from "zod";
import { unwrap } from "@/server/api";
import { getDatabase } from "@/server/supabase";
import type { advanceInput } from "@/shared/contracts/queue";

/** Ends the current song and starts the next, at most once per playback. */
export async function advance(
  input: z.output<typeof advanceInput> & { userId: string; sessionId: string },
) {
  return unwrap(
    await getDatabase().rpc("cmd_advance", {
      p_user: input.userId,
      p_command: input.commandId,
      p_session: input.sessionId,
      p_reason: input.reason,
      // The generated types do not know that these may be null.
      p_expected: input.expectedPlaybackId as string,
      p_played_ms: (input.playedMs ?? null) as number,
    }),
    z.object({ changed: z.boolean(), playbackId: z.uuid().nullable() }),
  );
}
