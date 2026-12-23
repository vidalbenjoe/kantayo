import { reserveSong } from "@/features/queue/index.server";
import { apiRoute, readBody, readId } from "@/server/api";
import { reserveSongInput } from "@/shared/contracts/queue";

export const POST = apiRoute<{ sessionId: string }>(
  async (request, { userId }, params) =>
    reserveSong({
      userId,
      sessionId: readId(params.sessionId),
      ...(await readBody(request, reserveSongInput)),
    }),
);
