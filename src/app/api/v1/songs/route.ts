import { searchSongs } from "@/features/catalog/index.server";
import { publicApiRoute, readQuery } from "@/server/api";
import { songSearchInput } from "@/shared/contracts/catalog";

export const GET = publicApiRoute(60, async (request, ipHash) =>
  searchSongs({ ...readQuery(request, songSearchInput), ipHash }),
);
