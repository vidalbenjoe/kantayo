import { addLyrics } from "@/features/admin/index.server";
import { adminRoute, readBody, readId } from "@/server/api";
import { lyricsUploadInput } from "@/shared/contracts/admin";

export const POST = adminRoute<{ sourceId: string }>(
  async (request, actor, { sourceId }) =>
    addLyrics(
      actor,
      readId(sourceId),
      await readBody(request, lyricsUploadInput, 3_000_000),
    ),
);
