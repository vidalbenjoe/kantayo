import { saveRights } from "@/features/admin/index.server";
import { adminRoute, readBody, readId } from "@/server/api";
import { rightsInput } from "@/shared/contracts/admin";

export const PATCH = adminRoute<{ rightsId: string }>(
  async (request, actor, { rightsId }) =>
    saveRights(actor, readId(rightsId), await readBody(request, rightsInput)),
);
