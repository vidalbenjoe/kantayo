import { endRoom } from "@/features/admin/index.server";
import { adminRoute, readId } from "@/server/api";

export const POST = adminRoute<{ roomId: string }>(
  async (_, actor, { roomId }) => endRoom(actor, readId(roomId)),
);
