import { setFavorite } from "@/features/catalog/index.server";
import { apiRoute, readId } from "@/server/api";

export const PUT = apiRoute<{ songId: string }>((_, { userId }, { songId }) =>
  setFavorite(userId, readId(songId), true),
);

export const DELETE = apiRoute<{ songId: string }>(
  (_, { userId }, { songId }) => setFavorite(userId, readId(songId), false),
);
