import { cancelReservation } from "@/features/queue/index.server";
import { apiRoute, readBody, readId } from "@/server/api";
import { commandInput } from "@/shared/contracts/sessions";

export const DELETE = apiRoute<{ sessionId: string; itemId: string }>(
  async (request, { userId }, params) =>
    cancelReservation({
      userId,
      sessionId: readId(params.sessionId),
      itemId: readId(params.itemId),
      ...(await readBody(request, commandInput)),
    }),
);
