import { finishUpload } from "@/features/admin/index.server";
import { adminRoute, readBody, readId } from "@/server/api";
import { finishUploadInput } from "@/shared/contracts/admin";

export const POST = adminRoute<{ uploadId: string }>(
  async (request, actor, { uploadId }) =>
    finishUpload(
      actor,
      readId(uploadId),
      await readBody(request, finishUploadInput),
    ),
);
