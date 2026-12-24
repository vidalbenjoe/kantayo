import { getYouTubeSong } from "@/features/catalog/index.server";
import { apiRoute, readBody, readId } from "@/server/api";
import { youtubeSongInput } from "@/shared/contracts/catalog";

export const POST = apiRoute<{ sessionId: string }>(
  async (request, { userId }, params) =>
    getYouTubeSong({
      userId,
      sessionId: readId(params.sessionId),
      ...(await readBody(request, youtubeSongInput)),
    }),
);
