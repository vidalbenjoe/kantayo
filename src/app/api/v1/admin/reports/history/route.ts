import { getHistory } from "@/features/admin/index.server";
import { adminRoute, readQuery } from "@/server/api";
import { historyQuery } from "@/shared/contracts/admin";

export const GET = adminRoute(async (request, actor) =>
  getHistory(actor, readQuery(request, historyQuery)),
);
