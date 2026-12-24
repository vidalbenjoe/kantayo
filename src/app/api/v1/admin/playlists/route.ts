import { getPlaylist } from "@/features/admin/index.server";
import { adminRoute, readBody } from "@/server/api";
import { playlistInput } from "@/shared/contracts/admin";

export const POST = adminRoute(async (request, actor) =>
  getPlaylist(actor, (await readBody(request, playlistInput)).playlistId),
);
