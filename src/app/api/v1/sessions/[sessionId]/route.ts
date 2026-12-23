import { updateSession } from "@/features/sessions/index.server";
import { apiRoute, readBody, readId } from "@/server/api";
import { updateSessionInput } from "@/shared/contracts/sessions";

export const PATCH = apiRoute<{ sessionId: string }>(
  async (request, { userId }, params) => {
    const { commandId, ...changes } = await readBody(
      request,
      updateSessionInput,
    );
    return updateSession({
      userId,
      commandId,
      sessionId: readId(params.sessionId),
      changes: changes as Record<string, string | number | boolean>,
    });
  },
);
