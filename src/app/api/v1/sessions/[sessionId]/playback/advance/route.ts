import { advance } from "@/features/playback/index.server";
import { apiRoute, readBody, readId } from "@/server/api";
import { advanceInput } from "@/shared/contracts/queue";

export const POST = apiRoute<{ sessionId: string }>(
  async (request, { userId }, params) =>
    advance({
      userId,
      sessionId: readId(params.sessionId),
      ...(await readBody(request, advanceInput)),
    }),
);
