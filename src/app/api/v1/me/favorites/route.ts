import { getFavorites } from "@/features/catalog/index.server";
import { apiRoute } from "@/server/api";

export const GET = apiRoute((_, { userId }) => getFavorites(userId));
