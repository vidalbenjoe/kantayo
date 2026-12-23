import { renameMember } from "@/features/sessions/index.server";
import { apiRoute, readBody, readId } from "@/server/api";
import { renameInput } from "@/shared/contracts/sessions";

export const PATCH = apiRoute<{ sessionId: string }>(
  async (request, { userId }, params) =>
    renameMember({
      userId,
      sessionId: readId(params.sessionId),
      memberId: null,
      ...(await readBody(request, renameInput)),
    }),
);
