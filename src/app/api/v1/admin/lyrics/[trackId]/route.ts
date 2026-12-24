import { updateLyrics } from "@/features/admin/index.server";
import { adminRoute, readBody, readId } from "@/server/api";
import { updateLyricsInput } from "@/shared/contracts/admin";

export const PATCH = adminRoute<{ trackId: string }>(
  async (request, actor, { trackId }) =>
    updateLyrics(
      actor,
      readId(trackId),
      await readBody(request, updateLyricsInput),
    ),
);
