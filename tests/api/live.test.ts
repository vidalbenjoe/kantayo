import type { RealtimeChannel } from "@supabase/supabase-js";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { readRoomEvent, type RoomEvent } from "@/shared/contracts/realtime";
import { addGuest, addHost, openRoom, Person, type Room } from "./client";

const open: Person[] = [];
afterEach(() =>
  Promise.all(
    open.splice(0).map((person) => person.supabase.removeAllChannels()),
  ),
);

/** Listens as this person, and keeps what arrives with its arrival time. */
async function listen(person: Person, topic: string, isPrivate = true) {
  const { realtime } = person.supabase;
  const { data } = await person.supabase.auth.getSession();
  await realtime.setAuth(data.session?.access_token ?? null);
  open.push(person);
  const heard: { event: RoomEvent; at: number }[] = [];
  const channel = person.supabase
    .channel(topic, { config: { private: isPrivate } })
    .on("broadcast", { event: "*" }, ({ event, payload }) => {
      const known = readRoomEvent(event, payload);
      if (known) heard.push({ event: known, at: Date.now() });
    });
  const status = await new Promise<string>((resolve) =>
    channel.subscribe(resolve),
  );
  return {
    heard,
    status,
    channel,
    names: () => heard.map((h) => h.event.name),
  };
}

const topicOf = async (room: Room) =>
  (await room.tv.snapshot(room.sessionId, "display")).channelTopic;
const arrives = (check: () => void) => vi.waitFor(check, { timeout: 5000 });

// After a restart, Supabase says "subscribed" shortly before it starts to deliver.
// Screens recover from that by themselves; these tests wait for it to pass.
beforeAll(async () => {
  const room = await openRoom();
  const topic = await topicOf(room);
  await vi.waitFor(
    async () => {
      await room.tv.supabase.removeAllChannels();
      const { status, heard } = await listen(room.tv, topic);
      expect(status).toBe("SUBSCRIBED");
      for (let attempt = 0; attempt < 10 && heard.length === 0; attempt++) {
        await room.tv.command("PATCH", room.path, { name: "Warm up" });
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      expect(heard).not.toEqual([]);
    },
    { timeout: 40_000, interval: 1000 },
  );
}, 60_000);

test("everyone in the room hears a change", async () => {
  const room = await openRoom();
  const guest = await addGuest(room);
  const topic = await topicOf(room);
  const [tv, phone] = await Promise.all([
    listen(room.tv, topic),
    listen(guest, topic),
  ]);
  await addGuest(room, "Niño");
  await arrives(() => {
    for (const { heard } of [tv, phone]) {
      expect(heard).toHaveLength(1);
      expect(heard[0]!.event.data.members?.map((m) => m.displayName)).toEqual([
        "Tita Baby",
        "Niño",
      ]);
    }
  });
});

test("strangers and other rooms cannot listen", async () => {
  const room = await openRoom();
  const other = await openRoom();
  const topic = await topicOf(room);
  const stranger = await listen(await Person.create(), topic);
  const neighbour = await listen(other.tv, topic);
  expect([stranger.status, neighbour.status]).not.toContain("SUBSCRIBED");
});

test("a public channel with the same name hears nothing", async () => {
  const room = await openRoom();
  const spy = await listen(await Person.create(), await topicOf(room), false);
  const tv = await listen(room.tv, await topicOf(room));
  await addGuest(room);
  await arrives(() => expect(tv.heard).toHaveLength(1));
  expect(spy.heard).toEqual([]);
});

test("nobody in the room can send a fake message", async () => {
  const room = await openRoom();
  const guest = await addGuest(room);
  const topic = await topicOf(room);
  const tv = await listen(room.tv, topic);
  const phone = await listen(guest, topic);
  const fake = {
    type: "broadcast" as const,
    event: "session.ended",
    payload: { v: 1, revision: 99, data: {} },
  };
  await (phone.channel as RealtimeChannel).send(fake);
  await addGuest(room, "Real");
  await arrives(() => expect(tv.heard).toHaveLength(1));
  expect(tv.names()).toEqual(["state.changed"]);
});

test("a removed guest hears that the room moved, and then nothing", async () => {
  const room = await openRoom();
  const guest = await addGuest(room);
  const before = await listen(guest, await topicOf(room));
  await room.tv.command("DELETE", `${room.path}/members/${guest.memberId}`);
  await arrives(() => expect(before.names()).toEqual(["channel.moved"]));
  expect(JSON.stringify(before.heard[0]!.event.data)).toBe("{}");

  const topic = await topicOf(room);
  expect((await listen(guest, topic)).status).not.toBe("SUBSCRIBED");
  const tv = await listen(room.tv, topic);
  await addGuest(room, "Later");
  await arrives(() => expect(tv.heard).toHaveLength(1));
  expect(before.heard).toHaveLength(1);
});

test("codes are never sent, and ending is announced", async () => {
  const room = await openRoom();
  const host = await addHost(room);
  const { heard } = await listen(host, await topicOf(room));
  const rotated = await host.command("POST", `${room.path}/pairing/rotate`);
  // On a busy computer, the news that the host has joined may still be coming.
  const later = () =>
    heard.filter(({ event }) => event.revision >= rotated.body.revision!);
  const code = await host.call<{ pin: string; roomToken: string }>(
    "GET",
    `${room.path}/pairing`,
  );
  await host.command("POST", `${room.path}/end`);
  await arrives(() =>
    expect(later().map(({ event }) => event.name)).toEqual([
      "state.changed",
      "session.ended",
    ]),
  );
  expect(later()[0]!.event.data.session?.codeVersion).toBe(2);
  const everything = JSON.stringify(heard);
  expect(everything).not.toContain(code.body.data.pin);
  expect(everything).not.toContain(code.body.data.roomToken);
});

test("a full living room hears changes well within a second", async () => {
  const room = await openRoom();
  const topic = await topicOf(room);
  const guests = await Promise.all(
    Array.from({ length: 15 }, (_, n) => addGuest(room, `Guest ${n}`)),
  );
  const listeners = await Promise.all(
    [room.tv, ...guests].map((person) => listen(person, topic)),
  );
  const delays: number[] = [];
  for (let n = 0; n < 20; n++) {
    const counts = listeners.map(({ heard }) => heard.length);
    const sent = Date.now();
    await room.tv.command("PATCH", room.path, { name: `Name ${n}` });
    await arrives(() =>
      listeners.forEach(({ heard }, i) =>
        expect(heard.length).toBe(counts[i]! + 1),
      ),
    );
    listeners.forEach(({ heard }) => delays.push(heard.at(-1)!.at - sent));
  }
  delays.sort((a, b) => a - b);
  const p95 = delays[Math.floor(delays.length * 0.95)]!;
  console.log(
    `16 devices, 20 changes: median ${delays[delays.length / 2]} ms, 95% within ${p95} ms`,
  );
  expect(p95).toBeLessThan(1000);
}, 60_000);
