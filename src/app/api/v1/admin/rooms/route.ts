import { listRooms } from "@/features/admin/index.server";
import { adminRoute } from "@/server/api";

export const GET = adminRoute((_, actor) => listRooms(actor));
