import { commitImport } from "@/features/admin/index.server";
import { adminRoute, readBody, readId } from "@/server/api";
import { commitImportInput } from "@/shared/contracts/admin";

export const POST = adminRoute<{ importId: string }>(
  async (request, actor, { importId }) =>
    commitImport(
      actor,
      readId(importId),
      (await readBody(request, commitImportInput)).publish,
    ),
);
