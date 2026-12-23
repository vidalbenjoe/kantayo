import { claimPlayer } from "@/features/playback/index.server";
import { apiRoute, readBody, readId } from "@/server/api";
import { claimPlayerInput } from "@/shared/contracts/player";

export const POST = apiRoute<{ sessionId: string }>(
  async (request, { userId }, params) =>
    claimPlayer({
      userId,
      sessionId: readId(params.sessionId),
      ...(await readBody(request, claimPlayerInput)),
    }),
);
