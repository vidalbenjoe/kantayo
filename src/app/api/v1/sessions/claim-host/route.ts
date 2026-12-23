import { claimHost } from "@/features/sessions/index.server";
import { apiRoute, readBody } from "@/server/api";
import { claimHostInput } from "@/shared/contracts/sessions";

export const POST = apiRoute(async (request, { userId }) =>
  claimHost({ userId, ...(await readBody(request, claimHostInput)) }),
);
