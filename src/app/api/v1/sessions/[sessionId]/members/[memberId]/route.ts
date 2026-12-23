import { removeMember, renameMember } from "@/features/sessions/index.server";
import { apiRoute, readBody, readId } from "@/server/api";
import { commandInput, renameInput } from "@/shared/contracts/sessions";

type Params = { sessionId: string; memberId: string };

export const PATCH = apiRoute<Params>(async (request, { userId }, params) =>
  renameMember({
    userId,
    sessionId: readId(params.sessionId),
    memberId: readId(params.memberId),
    ...(await readBody(request, renameInput)),
  }),
);

export const DELETE = apiRoute<Params>(async (request, { userId }, params) =>
  removeMember({
    userId,
    sessionId: readId(params.sessionId),
    memberId: readId(params.memberId),
    ...(await readBody(request, commandInput)),
  }),
);
