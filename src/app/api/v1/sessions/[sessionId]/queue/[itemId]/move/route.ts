import { moveReservation } from "@/features/queue/index.server";
import { apiRoute, readBody, readId } from "@/server/api";
import { moveItemInput } from "@/shared/contracts/queue";

export const POST = apiRoute<{ sessionId: string; itemId: string }>(
  async (request, { userId }, params) =>
    moveReservation({
      userId,
      sessionId: readId(params.sessionId),
      itemId: readId(params.itemId),
      ...(await readBody(request, moveItemInput)),
    }),
);
