import { beginUpload } from "@/features/admin/index.server";
import { adminRoute, readBody } from "@/server/api";
import { beginUploadInput } from "@/shared/contracts/admin";

export const POST = adminRoute(async (request, actor) =>
  beginUpload(actor, await readBody(request, beginUploadInput)),
);
