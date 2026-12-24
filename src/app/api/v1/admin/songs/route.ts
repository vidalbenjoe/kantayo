import { listSongs, saveSong } from "@/features/admin/index.server";
import { adminRoute, readBody, readQuery } from "@/server/api";
import { adminSongInput, adminSongsQuery } from "@/shared/contracts/admin";

export const GET = adminRoute(async (request, actor) =>
  listSongs(actor, readQuery(request, adminSongsQuery)),
);
export const POST = adminRoute(async (request, actor) =>
  saveSong(actor, null, await readBody(request, adminSongInput)),
);
