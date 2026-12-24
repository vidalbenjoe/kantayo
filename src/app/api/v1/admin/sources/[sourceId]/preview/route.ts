import { previewSource } from "@/features/admin/index.server";
import { adminRoute, readId } from "@/server/api";

export const GET = adminRoute<{ sourceId: string }>(
  async (_, actor, { sourceId }) => previewSource(actor, readId(sourceId)),
);
