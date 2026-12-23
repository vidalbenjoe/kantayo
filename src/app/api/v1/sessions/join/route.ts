import { joinSession } from "@/features/sessions/index.server";
import { apiRoute, readBody } from "@/server/api";
import { joinSessionInput } from "@/shared/contracts/sessions";

export const POST = apiRoute(async (request, caller) =>
  joinSession({ ...caller, ...(await readBody(request, joinSessionInput)) }),
);
