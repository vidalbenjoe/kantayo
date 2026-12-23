import { leaveSession } from "@/features/sessions/index.server";
import { apiRoute, readBody, readId } from "@/server/api";
import { commandInput } from "@/shared/contracts/sessions";

export const POST = apiRoute<{ sessionId: string }>(
  async (request, { userId }, params) =>
    leaveSession({
      userId,
      sessionId: readId(params.sessionId),
      ...(await readBody(request, commandInput)),
    }),
);
