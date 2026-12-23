import "server-only";
import { z } from "zod";
import { unwrap } from "@/server/api";
import { getDatabase } from "@/server/supabase";

type RoomCommand = { userId: string; commandId: string; sessionId: string };

const nothing = z.object({}).transform(() => ({}));

const ids = (input: RoomCommand) => ({
  p_user: input.userId,
  p_command: input.commandId,
  p_session: input.sessionId,
});

export async function reserveSong(input: RoomCommand & { songId: string }) {
  return unwrap(
    await getDatabase().rpc("cmd_reserve_song", {
      ...ids(input),
      p_song: input.songId,
    }),
    z.object({ itemId: z.uuid(), position: z.int() }),
  );
}

export async function cancelReservation(
  input: RoomCommand & { itemId: string },
) {
  return unwrap(
    await getDatabase().rpc("cmd_cancel_item", {
      ...ids(input),
      p_item: input.itemId,
    }),
    nothing,
  );
}

export async function moveReservation(
  input: RoomCommand & { itemId: string; afterItemId: string | null },
) {
  return unwrap(
    await getDatabase().rpc("cmd_move_item", {
      ...ids(input),
      p_item: input.itemId,
      // The generated types do not know that this may be null.
      p_after: input.afterItemId as string,
    }),
    nothing,
  );
}
