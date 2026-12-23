// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { RoomEvent } from "@/shared/contracts/realtime";
import type { SessionSnapshot } from "@/shared/contracts/sessions";
import { createRoomSync, type Connection } from "./room-sync";
import type { RoomState } from "./room-state";

/** A server with a room, whose live messages the test can interfere with. */
function createRoom() {
  let revision = 1;
  let epoch = 1;
  let names: string[] = [];
  const log: RoomEvent[] = [];
  const room = {
    up: true,
    live: true,
    gone: false,
    snapshots: 0,
    heartbeats: 0,
    deliver: (event: RoomEvent) => room.send(event),
    send: (() => {}) as (event: RoomEvent) => void,
    status: (() => {}) as (listening: boolean) => void,
    topics: [] as string[],
    log,
    get revision() {
      return revision;
    },
    snapshot: (): SessionSnapshot => ({
      session: {
        id: "room",
        name: "Room",
        codeVersion: 1,
        rules: {
          joiningLocked: false,
          reservationsLocked: false,
          maxActivePerGuest: 3,
          allowDuplicateSongs: false,
        },
      },
      me: { memberId: "me", role: "guest", displayName: "Me" },
      members: names.map((displayName) => ({
        memberId: displayName,
        role: "guest",
        displayName,
        online: true,
      })),
      queue: [],
      playback: {
        playbackId: null,
        item: null,
        stalled: false,
        problem: null,
        durationMs: null,
        desiredStatus: "playing",
        seekSeq: 0,
        seekToMs: 0,
        volume: 80,
        muted: false,
        reportedStatus: "loading",
        positionMs: 0,
        positionReportedAt: "2026-01-01T00:00:00Z",
        playerEpoch: 0,
        playerOnline: false,
      },
      channelTopic: `session:room:${epoch}`,
    }),
    join(name: string) {
      names = [...names, name];
      revision++;
      const event: RoomEvent = {
        name: "state.changed",
        revision,
        data: { members: room.snapshot().members },
      };
      log.push(event);
      room.deliver(event);
    },
    move() {
      epoch++;
      revision++;
      room.deliver({ name: "channel.moved", revision, data: {} });
    },
  };
  return room;
}

function connect(room: ReturnType<typeof createRoom>) {
  const seen = {
    state: null as RoomState | null,
    connection: "slow" as Connection,
    gone: false,
    history: [] as number[],
    names: () => seen.state?.snapshot.members.map((m) => m.displayName) ?? [],
  };
  const answer = async <T>(value: () => T) => {
    // Answer with what is true now, but only after a delay.
    if (!room.up) throw new Error("offline");
    if (room.gone) throw new Error("gone");
    const result = value();
    await new Promise((resolve) => setTimeout(resolve, 50));
    return result;
  };
  const sync = createRoomSync(
    {
      getSnapshot: () => {
        room.snapshots++;
        return answer(() => ({
          data: room.snapshot(),
          revision: room.revision,
        }));
      },
      heartbeat: () => {
        room.heartbeats++;
        return answer(() => ({ revision: room.revision }));
      },
      openChannel: (topic, onEvent, onStatus) => {
        room.topics.push(topic);
        room.send = onEvent;
        room.status = onStatus;
        const timer = setTimeout(() => onStatus(room.live), 100);
        return () => clearTimeout(timer);
      },
      isGone: (error) => (error as Error).message === "gone",
    },
    {
      heartbeatMs: 15_000,
      onChange(state, connection) {
        seen.state = state;
        seen.connection = connection;
        if (state) seen.history.push(state.revision);
      },
      onGone: () => (seen.gone = true),
    },
  );
  sync.start();
  return { sync, seen };
}

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("live", () => {
  test("shows a change at once, without asking the server", async () => {
    const room = createRoom();
    const { seen } = connect(room);
    await pass(1000);
    expect(seen.connection).toBe("live");
    const asked = room.snapshots;
    room.join("Ana");
    expect(seen.names()).toEqual(["Ana"]);
    await pass(1000);
    expect(room.snapshots).toBe(asked);
  });

  test("misses nothing that happens while it is still connecting", async () => {
    const room = createRoom();
    const { seen } = connect(room);
    // Somebody joins every 10 ms, across every step of connecting.
    for (let n = 0; n < 40; n++) {
      room.join(`P${n}`);
      await pass(10);
    }
    await pass(1000);
    expect(seen.names()).toHaveLength(40);
  });

  test("a lost message is noticed at the next one", async () => {
    const room = createRoom();
    const { seen } = connect(room);
    await pass(1000);
    room.deliver = () => {};
    room.join("Lost");
    room.deliver = (event) => room.send(event);
    room.join("Next");
    await pass(700);
    expect(seen.names()).toEqual(["Lost", "Next"]);
  });

  test("a lost last message is noticed by the heartbeat", async () => {
    const room = createRoom();
    const { seen } = connect(room);
    await pass(1000);
    room.deliver = () => {};
    room.join("Lost");
    await pass(14_000);
    expect(seen.names()).toEqual([]);
    await pass(2000);
    expect(seen.names()).toEqual(["Lost"]);
  });

  test("lost, repeated and reordered messages always end up right", async () => {
    for (let round = 0; round < 60; round++) {
      const room = createRoom();
      const { sync, seen } = connect(room);
      const held: RoomEvent[] = [];
      room.deliver = (event) => {
        const luck = Math.random();
        if (luck < 0.25) return;
        if (luck < 0.5) return void held.push(event);
        room.send(event);
        if (luck < 0.65) room.send(event);
        if (luck > 0.8) held.splice(0).reverse().forEach(room.send);
      };
      for (let n = 0; n < 12; n++) {
        room.join(`P${n}`);
        await pass(Math.random() * 200);
      }
      held.forEach(room.send);
      await pass(20_000);
      expect(seen.state?.revision).toBe(room.revision);
      expect(seen.names()).toHaveLength(12);
      // The screen never went back to something older.
      expect(seen.history).toEqual([...seen.history].sort((a, b) => a - b));
      sync.stop();
    }
  });

  test("follows the room to a new channel", async () => {
    const room = createRoom();
    const { seen } = connect(room);
    await pass(1000);
    room.move();
    await pass(1000);
    expect(room.topics).toEqual(["session:room:1", "session:room:2"]);
    room.join("Ana");
    expect(seen.names()).toEqual(["Ana"]);
    expect(seen.connection).toBe("live");
  });
});

describe("trouble", () => {
  test("without a live channel it keeps up by asking", async () => {
    const room = createRoom();
    room.live = false;
    const { seen } = connect(room);
    await pass(1000);
    expect(seen.connection).toBe("slow");
    room.deliver = () => {};
    room.join("Ana");
    await pass(5100);
    expect(seen.names()).toEqual(["Ana"]);
  });

  test("failing to go live never delays the regular checks", async () => {
    const room = createRoom();
    room.live = false;
    const { seen } = connect(room);
    room.deliver = () => {};
    await pass(1000);
    for (let n = 1; n <= 60; n++) {
      room.join(`P${n}`);
      await pass(5200);
      expect(seen.names()).toHaveLength(n);
    }
  });

  test("it returns to live by itself, trying less and less often", async () => {
    const room = createRoom();
    room.live = false;
    const { seen } = connect(room);
    await pass(5 * 60_000);
    expect(room.topics.length).toBeGreaterThan(4);
    expect(room.topics.length).toBeLessThan(12);
    room.live = true;
    await pass(61_000);
    expect(seen.connection).toBe("live");
  });

  test("offline keeps the last view and recovers within seconds", async () => {
    const room = createRoom();
    const { sync, seen } = connect(room);
    await pass(1000);
    room.join("Ana");
    room.up = false;
    room.deliver = () => {};
    sync.setOnline(false);
    expect(seen.connection).toBe("offline");
    expect(seen.names()).toEqual(["Ana"]);
    room.join("Ben");
    await pass(60_000);
    expect(seen.connection).toBe("offline");
    room.up = true;
    await pass(5100);
    expect(seen.names()).toEqual(["Ana", "Ben"]);
    expect(seen.connection).toBe("live");
  });

  test("an answer that was already on its way does not hide an outage", async () => {
    const room = createRoom();
    const { sync, seen } = connect(room);
    await pass(1000);
    void sync.refresh();
    await pass(10);
    room.up = false;
    sync.setOnline(false);
    await pass(1000);
    expect(seen.connection).toBe("offline");
    // Some browsers report this wrongly, so a later answer does count.
    room.up = true;
    await pass(5100);
    expect(seen.connection).toBe("live");
  });

  test("after a long time away it is live again at once", async () => {
    const room = createRoom();
    const { sync, seen } = connect(room);
    await pass(1000);
    room.up = false;
    room.live = false;
    sync.setOnline(false);
    room.status(false);
    await pass(10 * 60_000);
    room.up = true;
    room.live = true;
    sync.setOnline(true);
    await pass(300);
    expect(seen.connection).toBe("live");
  });

  test("a hidden page rests, and catches up when shown", async () => {
    const room = createRoom();
    const { sync, seen } = connect(room);
    await pass(1000);
    sync.setVisible(false);
    room.deliver = () => {};
    const asked = room.heartbeats + room.snapshots;
    room.join("Ana");
    await pass(10 * 60_000);
    expect(room.heartbeats + room.snapshots).toBe(asked);
    sync.setVisible(true);
    await pass(100);
    expect(seen.names()).toEqual(["Ana"]);
  });

  test("being removed or ended stops everything", async () => {
    const room = createRoom();
    const { seen } = connect(room);
    await pass(1000);
    room.gone = true;
    room.send({ name: "session.ended", revision: 2, data: {} });
    await pass(100);
    expect(seen.gone).toBe(true);
    const asked = room.heartbeats + room.snapshots;
    await pass(10 * 60_000);
    expect(room.heartbeats + room.snapshots).toBe(asked);
    expect(vi.getTimerCount()).toBe(0);
  });
});

test("a quiet room costs few requests", async () => {
  const room = createRoom();
  connect(room);
  await pass(1000);
  const before = room.heartbeats + room.snapshots;
  await pass(60 * 60_000);
  expect(room.heartbeats + room.snapshots - before).toBeLessThanOrEqual(241);
});

test("after a command it waits for the live result, or asks for it", async () => {
  const room = createRoom();
  const { sync, seen } = connect(room);
  await pass(1000);
  room.join("Ana");
  const asked = room.snapshots;
  await sync.catchUp(room.revision);
  expect(room.snapshots).toBe(asked);

  room.deliver = () => {};
  room.join("Ben");
  const done = sync.catchUp(room.revision);
  await pass(600);
  await done;
  expect(seen.names()).toEqual(["Ana", "Ben"]);
});
