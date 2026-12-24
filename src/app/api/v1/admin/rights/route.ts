import { listRights, saveRights } from "@/features/admin/index.server";
import { adminRoute, readBody } from "@/server/api";
import { rightsInput } from "@/shared/contracts/admin";

export const GET = adminRoute((_, actor) => listRights(actor));
export const POST = adminRoute(async (request, actor) =>
  saveRights(actor, null, await readBody(request, rightsInput)),
);
