import { controlPlayback } from "@/features/playback/index.server";
import { apiRoute, readBody, readId } from "@/server/api";
import { controlInput } from "@/shared/contracts/player";

export const POST = apiRoute<{ sessionId: string }>(
  async (request, { userId }, params) =>
    controlPlayback({
      userId,
      sessionId: readId(params.sessionId),
      ...(await readBody(request, controlInput)),
    }),
);
