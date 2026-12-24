import { checkImport } from "@/features/admin/index.server";
import { adminRoute, readBody } from "@/server/api";
import { importInput } from "@/shared/contracts/admin";

export const POST = adminRoute(async (request, actor) =>
  checkImport(actor, (await readBody(request, importInput, 3_000_000)).csv),
);
