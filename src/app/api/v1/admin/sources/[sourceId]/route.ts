import { updateSource } from "@/features/admin/index.server";
import { adminRoute, readBody, readId } from "@/server/api";
import { updateSourceInput } from "@/shared/contracts/admin";

export const PATCH = adminRoute<{ sourceId: string }>(
  async (request, actor, { sourceId }) =>
    updateSource(
      actor,
      readId(sourceId),
      await readBody(request, updateSourceInput),
    ),
);
