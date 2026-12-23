import type { RoomEvent } from "@/shared/contracts/realtime";
import type { SessionSnapshot } from "@/shared/contracts/sessions";
import { applyEvent, type RoomState } from "./room-state";

/**
 * Keeps one device's view of a room correct. Live messages make it fast;
 * snapshots make it right. Used by both phones and the TV.
 *
 * Everything outside (server, live channel) comes in through RoomPorts, so
 * tests can lose, repeat and reorder messages at will.
 */
export type RoomPorts = {
  getSnapshot: () => Promise<{ data: SessionSnapshot; revision: number }>;
  heartbeat: () => Promise<{ revision: number }>;
  /** Starts listening, and returns a function that stops it. */
  openChannel: (
    topic: string,
    onEvent: (event: RoomEvent) => void,
    onStatus: (listening: boolean) => void,
  ) => () => void;
  /** Whether an error means that this device is out of the room for good. */
  isGone: (error: unknown) => boolean;
};

/** "slow" works by asking regularly, because the live channel is not available. */
export type Connection = "live" | "slow" | "offline";

type RoomSyncOptions = {
  heartbeatMs: number;
  onChange: (state: RoomState | null, connection: Connection) => void;
  onGone: (error: unknown) => void;
};

const pollMs = 5000;
/** Online marks are not announced, so read everything now and then. */
const refreshEveryMs = 60_000;
/** Spreads the requests of a full room after a missed message. */
const maxJitterMs = 500;
const commandWaitMs = 400;
const maxReopenMs = 60_000;

export type RoomSync = ReturnType<typeof createRoomSync>;

export function createRoomSync(ports: RoomPorts, options: RoomSyncOptions) {
  let state: RoomState | null = null;
  let early: RoomEvent[] = [];
  let stopped = false;
  let paused = false;
  let reachable = true;
  /** Counts reports of a lost network, to recognise answers from before one. */
  let outages = 0;

  let listening = false;
  let topic: string | null = null;
  let closeChannel: (() => void) | null = null;
  let reopenMs = pollMs;

  let refreshing: Promise<void> | null = null;
  let refreshAgain = false;
  let refreshedAt = 0;

  let tickTimer: ReturnType<typeof setTimeout> | undefined;
  let reopenTimer: ReturnType<typeof setTimeout> | undefined;
  let gapTimer: ReturnType<typeof setTimeout> | undefined;

  const connection = (): Connection =>
    !reachable ? "offline" : listening ? "live" : "slow";
  const notify = () => {
    if (!stopped) options.onChange(state, connection());
  };

  function stop() {
    stopped = true;
    clearTimeout(tickTimer);
    clearTimeout(reopenTimer);
    clearTimeout(gapTimer);
    closeChannel?.();
    closeChannel = null;
  }

  function leave(error: unknown) {
    if (stopped) return;
    stop();
    options.onGone(error);
  }

  // ---------------------------------------------------------------- snapshots

  /** Reads the whole room. Calls made meanwhile share one more read after it. */
  function refresh(): Promise<void> {
    if (refreshing) {
      refreshAgain = true;
      return refreshing;
    }
    refreshing = (async () => {
      do {
        refreshAgain = false;
        const outagesBefore = outages;
        try {
          const { data, revision } = await ports.getSnapshot();
          if (stopped) return;
          // Back after being away: the long pauses were for a server in
          // trouble, not for this, so try the live channel again at once.
          const answered = outages === outagesBefore;
          if (answered && !reachable && !listening) {
            clearTimeout(reopenTimer);
            reopenMs = pollMs;
            topic = null;
          }
          if (answered) reachable = true;
          refreshedAt = Date.now();
          // A live message may have overtaken this answer.
          if (!state || revision >= state.revision) {
            state = { revision, snapshot: data };
          }
          replayEarly();
          listenTo(state.snapshot.channelTopic);
          notify();
        } catch (error) {
          if (stopped) return;
          if (ports.isGone(error)) return leave(error);
          reachable = false;
          notify();
          schedule();
          return;
        }
      } while (refreshAgain && !stopped);
    })().finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  function replayEarly() {
    const waiting = early.sort((a, b) => a.revision - b.revision);
    early = [];
    for (const event of waiting) receive(event);
  }

  // ------------------------------------------------------------- live messages

  function receive(event: RoomEvent) {
    if (stopped) return;
    if (event.name === "session.ended" || event.name === "channel.moved") {
      // The server knows whether we are still in, and where the room went.
      void refresh();
      return;
    }
    const next = state ? applyEvent(state, event) : "gap";
    if (next === "gap") {
      early.push(event);
      if (refreshing) refreshAgain = true;
      else {
        clearTimeout(gapTimer);
        gapTimer = setTimeout(refresh, Math.random() * maxJitterMs);
      }
      return;
    }
    if (next === state) return;
    state = next;
    notify();
  }

  function listenTo(wanted: string) {
    if (stopped || wanted === topic) return;
    clearTimeout(reopenTimer);
    closeChannel?.();
    listening = false;
    topic = wanted;
    let current = true;
    const close = ports.openChannel(
      wanted,
      (event) => {
        if (current) receive(event);
      },
      (up) => {
        if (!current || stopped) return;
        const changed = up !== listening;
        if (up) {
          listening = true;
          reopenMs = pollMs;
          // Something may have changed between reading and listening.
          void refresh();
        } else {
          dropChannel();
        }
        notify();
        // A failed attempt must not push back the regular check.
        if (changed) schedule();
      },
    );
    closeChannel = () => {
      current = false;
      close();
    };
  }

  function dropChannel() {
    listening = false;
    closeChannel?.();
    closeChannel = null;
    clearTimeout(reopenTimer);
    // Keeping the topic stops regular checks from trying again too early.
    reopenTimer = setTimeout(() => {
      topic = null;
      if (state) listenTo(state.snapshot.channelTopic);
    }, reopenMs);
    reopenMs = Math.min(reopenMs * 2, maxReopenMs);
  }

  // ------------------------------------------------------------ regular checks

  function schedule() {
    clearTimeout(tickTimer);
    if (stopped || paused) return;
    const healthy = listening && reachable;
    tickTimer = setTimeout(tick, healthy ? options.heartbeatMs : pollMs);
  }

  async function tick() {
    if (listening && reachable && Date.now() - refreshedAt < refreshEveryMs) {
      try {
        const { revision } = await ports.heartbeat();
        if (state && revision > state.revision) await refresh();
      } catch (error) {
        if (ports.isGone(error)) return leave(error);
        reachable = false;
        notify();
      }
    } else {
      await refresh();
    }
    schedule();
  }

  return {
    start() {
      void refresh().finally(schedule);
    },
    stop,
    refresh,
    /** Waits until this device shows the result of its own command. */
    async catchUp(revision: number) {
      const behind = () => !stopped && (state?.revision ?? 0) < revision;
      const giveUp = Date.now() + commandWaitMs;
      while (listening && behind() && Date.now() < giveUp) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      if (behind()) await refresh();
    },
    /** Phones pause hidden pages. Catch up as soon as this one returns. */
    setVisible(visible: boolean) {
      if (stopped) return;
      paused = !visible;
      if (paused) clearTimeout(tickTimer);
      else void refresh().finally(schedule);
    },
    /** The browser noticed that the network went away or came back. */
    setOnline(online: boolean) {
      if (stopped) return;
      if (online) return void refresh().finally(schedule);
      outages++;
      reachable = false;
      notify();
      schedule();
    },
  };
}
