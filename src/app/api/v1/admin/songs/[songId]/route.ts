import { getSong, saveSong } from "@/features/admin/index.server";
import { adminRoute, readBody, readId } from "@/server/api";
import { adminSongInput } from "@/shared/contracts/admin";

type Params = { songId: string };
export const GET = adminRoute<Params>(async (_, actor, { songId }) =>
  getSong(actor, readId(songId)),
);
export const PATCH = adminRoute<Params>(async (request, actor, { songId }) =>
  saveSong(actor, readId(songId), await readBody(request, adminSongInput)),
);
