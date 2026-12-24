import { searchYouTube } from "@/features/catalog/index.server";
import { apiRoute, readBody, readId } from "@/server/api";
import { youtubeSearchInput } from "@/shared/contracts/catalog";

export const POST = apiRoute<{ sessionId: string }>(
  async (request, { userId }, params) =>
    searchYouTube({
      userId,
      sessionId: readId(params.sessionId),
      ...(await readBody(request, youtubeSearchInput)),
    }),
);
