import { setSongStatus } from "@/features/admin/index.server";
import { adminRoute, readId } from "@/server/api";

export const POST = adminRoute<{ songId: string }>(
  async (_, actor, { songId }) =>
    setSongStatus(actor, readId(songId), "published"),
);
