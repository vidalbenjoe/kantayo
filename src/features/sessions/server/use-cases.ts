import "server-only";
import { z } from "zod";
import { unwrap } from "@/server/api";
import { readServerEnv } from "@/server/env";
import { getDatabase } from "@/server/supabase";
import type {
  CreatedSession,
  HostCode,
  RoomCode,
  SessionSnapshot,
} from "@/shared/contracts/sessions";
import { createPairingToken, readPairingToken } from "./pairing-token";

const nothing = z.object({}).transform(() => ({}));
const joined = z.object({ sessionId: z.uuid() });
const roomPairing = z.object({
  sessionId: z.uuid(),
  pin: z.string(),
  roomVersion: z.number(),
});
const fullPairing = roomPairing.extend({
  hostVersion: z.number(),
  hostExpiresAt: z.iso
    .datetime({ offset: true })
    .transform((time) => new Date(time).toISOString()),
});

const secret = () => readServerEnv().PAIRING_TOKEN_SECRET;

function toRoomCode(pairing: z.output<typeof roomPairing>): RoomCode {
  return {
    pin: pairing.pin,
    roomToken: createPairingToken(
      "room",
      pairing.sessionId,
      pairing.roomVersion,
      secret(),
    ),
  };
}

function toHostCode(pairing: z.output<typeof fullPairing>): HostCode {
  return {
    hostToken: createPairingToken(
      "host",
      pairing.sessionId,
      pairing.hostVersion,
      secret(),
    ),
    hostExpiresAt: pairing.hostExpiresAt,
  };
}

type Command = { userId: string; commandId: string };
type RoomCommand = Command & { sessionId: string };

export async function createSession(
  input: Command & { ipHash: string; name: string },
) {
  const { data, revision } = unwrap(
    await getDatabase().rpc("cmd_create_session", {
      p_user: input.userId,
      p_command: input.commandId,
      p_name: input.name,
      p_ip: input.ipHash,
    }),
    fullPairing,
  );
  const created: CreatedSession = {
    sessionId: data.sessionId,
    ...toRoomCode(data),
    ...toHostCode(data),
  };
  return { data: created, revision };
}

export async function joinSession(
  input: Command & { ipHash: string; displayName: string } & (
      { pin: string } | { token: string }
    ),
) {
  // A forged token still reaches the database, as a room that cannot exist, so
  // that it counts towards the limit on failed tries.
  const code =
    "pin" in input
      ? { p_pin: input.pin }
      : toRoom(readPairingToken("room", input.token, secret()));
  return unwrap(
    await getDatabase().rpc("cmd_join_session", {
      p_user: input.userId,
      p_command: input.commandId,
      p_display_name: input.displayName,
      p_ip: input.ipHash,
      ...code,
    }),
    joined,
  );
}

const noRoom = "00000000-0000-0000-0000-000000000000";
function toRoom(token: { sessionId: string; version: number } | null) {
  return {
    p_session: token?.sessionId ?? noRoom,
    p_version: token?.version ?? 0,
  };
}

export async function claimHost(
  input: Command & { displayName: string; token: string },
) {
  return unwrap(
    await getDatabase().rpc("cmd_claim_host", {
      p_user: input.userId,
      p_command: input.commandId,
      p_display_name: input.displayName,
      ...toRoom(readPairingToken("host", input.token, secret())),
    }),
    joined,
  );
}

export async function newHostCode(input: RoomCommand) {
  const { data, revision } = unwrap(
    await getDatabase().rpc("cmd_new_host_code", ids(input)),
    fullPairing,
  );
  return { data: toHostCode(data), revision };
}

export async function rotateRoomCode(input: RoomCommand) {
  const { data, revision } = unwrap(
    await getDatabase().rpc("cmd_rotate_code", ids(input)),
    fullPairing,
  );
  return { data: toRoomCode(data), revision };
}

export async function getRoomCode(userId: string, sessionId: string) {
  const { data, revision } = unwrap(
    await getDatabase().rpc("get_session_pairing", {
      p_user: userId,
      p_session: sessionId,
    }),
    roomPairing,
  );
  return { data: toRoomCode(data), revision };
}

export async function updateSession(
  input: RoomCommand & { changes: Record<string, string | number | boolean> },
) {
  return unwrap(
    await getDatabase().rpc("cmd_update_session", {
      ...ids(input),
      p_changes: input.changes,
    }),
    nothing,
  );
}

export async function renameMember(
  input: RoomCommand & { memberId: string | null; displayName: string },
) {
  return unwrap(
    await getDatabase().rpc("cmd_rename_member", {
      ...ids(input),
      // The generated types do not know that this argument may be null.
      p_member: input.memberId as string,
      p_display_name: input.displayName,
    }),
    nothing,
  );
}

export async function removeMember(input: RoomCommand & { memberId: string }) {
  return unwrap(
    await getDatabase().rpc("cmd_remove_member", {
      ...ids(input),
      p_member: input.memberId,
    }),
    nothing,
  );
}

export async function leaveSession(input: RoomCommand) {
  return unwrap(
    await getDatabase().rpc("cmd_leave_session", ids(input)),
    nothing,
  );
}

export async function endSession(input: RoomCommand) {
  return unwrap(
    await getDatabase().rpc("cmd_end_session", ids(input)),
    nothing,
  );
}

export async function getSnapshot(
  userId: string,
  sessionId: string,
  asDisplay: boolean,
) {
  return unwrap(
    await getDatabase().rpc("get_session_snapshot", {
      p_user: userId,
      p_session: sessionId,
      p_as_display: asDisplay,
    }),
    z.custom<SessionSnapshot>((value) => value !== null),
  );
}

export async function heartbeat(
  userId: string,
  sessionId: string,
  asDisplay: boolean,
) {
  return unwrap(
    await getDatabase().rpc("touch_session_member", {
      p_user: userId,
      p_session: sessionId,
      p_as_display: asDisplay,
    }),
    nothing,
  );
}

function ids(input: RoomCommand) {
  return {
    p_user: input.userId,
    p_command: input.commandId,
    p_session: input.sessionId,
  };
}
