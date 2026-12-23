import { heartbeat } from "@/features/sessions/index.server";
import { apiRoute, readId } from "@/server/api";

/** Has no body, so unlike commands it needs no id: repeating it is harmless. */
export const POST = apiRoute<{ sessionId: string }>(
  async (request, { userId }, params) =>
    heartbeat(
      userId,
      readId(params.sessionId),
      new URL(request.url).searchParams.get("as") === "display",
    ),
);
