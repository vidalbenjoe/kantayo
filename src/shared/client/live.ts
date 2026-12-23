import type { RealtimeChannel } from "@supabase/supabase-js";
import { readRoomEvent, type RoomEvent } from "@/shared/contracts/realtime";
import { getClient } from "./browser-auth";

/** Listens to one private channel. Returns a function that stops it. */
export function openLiveChannel(
  topic: string,
  onEvent: (event: RoomEvent) => void,
  onStatus: (listening: boolean) => void,
) {
  const client = getClient();
  let channel: RealtimeChannel | undefined;
  let closed = false;

  async function open() {
    // After trouble the library waits up to ten seconds between attempts. We
    // decide when to try, so clear its waiting connection and start at once.
    if (!client.realtime.isConnected()) await client.realtime.disconnect();
    // The server checks who we are when joining, so the token must be set first.
    await client.realtime.setAuth();
    if (closed) return;
    channel = client
      .channel(topic, { config: { private: true } })
      .on("broadcast", { event: "*" }, ({ event, payload }) => {
        const known = readRoomEvent(event, payload);
        if (known) onEvent(known);
      })
      .subscribe((status) => onStatus(status === "SUBSCRIBED"));
  }
  open().catch(() => {
    if (!closed) onStatus(false);
  });

  return () => {
    closed = true;
    if (channel) void client.removeChannel(channel);
  };
}
