import { getReport } from "@/features/admin/index.server";
import { adminRoute, readQuery } from "@/server/api";
import { reportQuery } from "@/shared/contracts/admin";

export const GET = adminRoute(async (request, actor) =>
  getReport(actor, readQuery(request, reportQuery)),
);
