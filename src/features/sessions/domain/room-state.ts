import type { RoomEvent } from "@/shared/contracts/realtime";
import type { SessionSnapshot } from "@/shared/contracts/sessions";

export type RoomState = { revision: number; snapshot: SessionSnapshot };

/**
 * Applies one live message. Returns the same state for an old or repeated
 * message, and "gap" when one before it is missing.
 */
export function applyEvent(
  state: RoomState,
  event: RoomEvent,
): RoomState | "gap" {
  if (event.revision <= state.revision) return state;
  if (event.revision > state.revision + 1) return "gap";
  return {
    revision: event.revision,
    snapshot: {
      ...state.snapshot,
      // Each slice replaces the same part completely.
      ...event.data,
    },
  };
}
