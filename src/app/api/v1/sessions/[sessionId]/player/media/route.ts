import { getPlayerMedia } from "@/features/playback/index.server";
import { apiRoute, readId, readQuery } from "@/server/api";
import { playerMediaQuery } from "@/shared/contracts/player";

export const GET = apiRoute<{ sessionId: string }>(
  async (request, { userId }, params) =>
    getPlayerMedia({
      userId,
      sessionId: readId(params.sessionId),
      ...readQuery(request, playerMediaQuery),
    }),
);
