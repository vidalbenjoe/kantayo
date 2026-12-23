import { getRoomCode } from "@/features/sessions/index.server";
import { apiRoute, readId } from "@/server/api";

export const GET = apiRoute<{ sessionId: string }>(
  async (_request, { userId }, params) =>
    getRoomCode(userId, readId(params.sessionId)),
);
