import { getFilters } from "@/features/catalog/index.server";
import { publicApiRoute } from "@/server/api";

export const GET = publicApiRoute(60, getFilters);
