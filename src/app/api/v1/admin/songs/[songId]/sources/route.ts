import { addSource } from "@/features/admin/index.server";
import { adminRoute, readBody, readId } from "@/server/api";
import { addSourceInput } from "@/shared/contracts/admin";

export const POST = adminRoute<{ songId: string }>(
  async (request, actor, { songId }) =>
    addSource(actor, readId(songId), await readBody(request, addSourceInput)),
);
