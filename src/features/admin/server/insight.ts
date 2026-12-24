import "server-only";
import { z } from "zod";
import { ApiError, unwrapData } from "@/server/api";
import { getDatabase } from "@/server/supabase";
import type {
  HistoryPage,
  historyQuery,
  OpenRooms,
  Report,
  reportQuery,
  Settings,
  settingsInput,
  UsageRow,
} from "@/shared/contracts/admin";

const as = <T>() => z.custom<T>((value) => value !== null);
const pageSize = 50;

export async function getReport(
  actor: string,
  { from, to }: z.output<typeof reportQuery>,
) {
  const answer = await getDatabase().rpc("admin_report", {
    p_actor: actor,
    p_from: from,
    p_to: to,
  });
  return { data: unwrapData(answer, as<Report>()) };
}

/** Every song with its permission, for a licensor. */
export async function getUsage(
  actor: string,
  { from, to }: z.output<typeof reportQuery>,
) {
  const answer = await getDatabase().rpc("admin_usage", {
    p_actor: actor,
    p_from: from,
    p_to: to,
  });
  return { data: unwrapData(answer, as<{ rows: UsageRow[] }>()) };
}

const cursorSchema = z.strictObject({
  at: z.iso.datetime({ offset: true }),
  id: z.uuid(),
});

export async function getHistory(
  actor: string,
  { from, to, cursor }: z.output<typeof historyQuery>,
): Promise<{ data: HistoryPage }> {
  const answer = await getDatabase().rpc("admin_history", {
    p_actor: actor,
    p_from: from,
    p_to: to,
    p_after: cursor ? readCursor(cursor) : null,
    p_limit: pageSize,
  });
  const { songs, next } = unwrapData(
    answer,
    z.object({
      songs: z.array(as<HistoryPage["songs"][number]>()),
      next: cursorSchema.nullable(),
    }),
  );
  return {
    data: {
      songs,
      nextCursor:
        next && Buffer.from(JSON.stringify(next)).toString("base64url"),
    },
  };
}

function readCursor(cursor: string) {
  try {
    return cursorSchema.parse(
      JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")),
    );
  } catch {
    throw new ApiError("INVALID_INPUT");
  }
}

export async function listRooms(actor: string) {
  const answer = await getDatabase().rpc("admin_list_rooms", {
    p_actor: actor,
  });
  return { data: unwrapData(answer, as<OpenRooms>()) };
}

export async function endRoom(actor: string, roomId: string) {
  const answer = await getDatabase().rpc("admin_end_room", {
    p_actor: actor,
    p_session: roomId,
  });
  return { data: unwrapData(answer, z.object({})) };
}

export async function getSettings(actor: string) {
  const answer = await getDatabase().rpc("admin_get_settings", {
    p_actor: actor,
  });
  return { data: unwrapData(answer, as<Settings>()) };
}

export async function saveSettings(
  actor: string,
  changes: z.output<typeof settingsInput>,
) {
  const answer = await getDatabase().rpc("admin_save_settings", {
    p_actor: actor,
    p_changes: changes,
  });
  return { data: unwrapData(answer, as<Settings>()) };
}
