import { getSettings, saveSettings } from "@/features/admin/index.server";
import { adminRoute, readBody } from "@/server/api";
import { settingsInput } from "@/shared/contracts/admin";

export const GET = adminRoute((_, actor) => getSettings(actor));
export const PATCH = adminRoute(async (request, actor) =>
  saveSettings(actor, await readBody(request, settingsInput)),
);
