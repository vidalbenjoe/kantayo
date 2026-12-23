import { createSession } from "@/features/sessions/index.server";
import { apiRoute, readBody } from "@/server/api";
import { createSessionInput } from "@/shared/contracts/sessions";

export const POST = apiRoute(async (request, caller) =>
  createSession({
    ...caller,
    ...(await readBody(request, createSessionInput)),
  }),
);
