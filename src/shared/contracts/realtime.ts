import type { PlaybackState, QueueItem } from "./queue";
import type { RoomMember, SessionSnapshot } from "./sessions";

// Live messages. See docs/realtime-protocol.md.

export const protocolVersion = 1;

/** Each slice replaces the same part of the snapshot completely. */
export type RoomSlices = {
  session?: SessionSnapshot["session"];
  members?: RoomMember[];
  queue?: QueueItem[];
  playback?: PlaybackState;
};

export type RoomEvent = {
  name: "state.changed" | "channel.moved" | "session.ended";
  revision: number;
  data: RoomSlices;
};

const names = ["state.changed", "channel.moved", "session.ended"];

/**
 * Reads a live message, or returns null for one this version does not know.
 * Only our database can send on these channels, so the shape is trusted; this
 * check protects older pages from newer messages.
 */
export function readRoomEvent(
  name: string,
  payload: unknown,
): RoomEvent | null {
  if (!names.includes(name) || typeof payload !== "object" || !payload) {
    return null;
  }
  const { v, revision, data } = payload as Record<string, unknown>;
  if (v !== protocolVersion || typeof revision !== "number") return null;
  return {
    name: name as RoomEvent["name"],
    revision,
    data: (data ?? {}) as RoomSlices,
  };
}
