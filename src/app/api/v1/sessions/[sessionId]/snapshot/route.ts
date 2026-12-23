import { getSnapshot } from "@/features/sessions/index.server";
import { apiRoute, readId } from "@/server/api";

/** `?as=display` is the TV. Anything else is a person's phone. */
export const GET = apiRoute<{ sessionId: string }>(
  async (request, { userId }, params) =>
    getSnapshot(
      userId,
      readId(params.sessionId),
      new URL(request.url).searchParams.get("as") === "display",
    ),
);
