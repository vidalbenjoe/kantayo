import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, test } from "vitest";
import type { Song } from "@/shared/contracts/catalog";
import type { AdvanceResult, Reservation } from "@/shared/contracts/queue";
import {
  addGuest,
  addHost,
  openRoom,
  Person,
  someSongs,
  type Room,
} from "./client";

let songs: Song[];
beforeAll(async () => {
  songs = await someSongs(30);
});

const times = <T>(count: number, make: (index: number) => Promise<T>) =>
  Promise.all(Array.from({ length: count }, (_, index) => make(index)));
const count = (answers: { code: string }[], code: string) =>
  answers.filter((answer) => answer.code === code).length;

const reserve = (
  room: Room,
  person: Person,
  song: number,
  commandId = randomUUID(),
) =>
  person.call<Reservation>("POST", `${room.path}/queue`, {
    commandId,
    songId: songs[song]!.id,
  });
const advance = (
  room: Room,
  person: Person,
  reason: string,
  expected: string | null,
  more = {},
) =>
  person.command<AdvanceResult>("POST", `${room.path}/playback/advance`, {
    reason,
    expectedPlaybackId: expected,
    ...(person === room.tv ? { leaseId: room.leaseId } : {}),
    ...more,
  });
const look = (room: Room) => room.tv.snapshot(room.sessionId, "display");
const titles = async (room: Room) =>
  (await look(room)).queue.map((item) => item.song.title);

describe("reservations", () => {
  test("are in everyone's view, with the singer", async () => {
    const room = await openRoom();
    const guest = await addGuest(room, "Tita Baby");
    const answer = await reserve(room, guest, 0);
    expect(answer.body.data.position).toBe(1);
    const { queue } = await look(room);
    expect(queue).toEqual([
      {
        id: answer.body.data.itemId,
        memberId: guest.memberId,
        singerName: "Tita Baby",
        song: {
          id: songs[0]!.id,
          number: songs[0]!.number,
          title: songs[0]!.title,
          artist: songs[0]!.artist,
        },
      },
    ]);
  });

  test("a new name shows on songs that wait", async () => {
    const room = await openRoom();
    const guest = await addGuest(room, "Ana");
    await reserve(room, guest, 0);
    await guest.command("PATCH", `${room.path}/members/me`, {
      displayName: "Ate Ana",
    });
    expect((await look(room)).queue[0]!.singerName).toBe("Ate Ana");
  });

  test("the limit says how many are allowed", async () => {
    const room = await openRoom();
    const guest = await addGuest(room);
    await room.tv.command("PATCH", room.path, { maxActivePerGuest: 1 });
    await reserve(room, guest, 0);
    const answer = await reserve(room, guest, 1);
    expect([answer.status, answer.code]).toEqual([
      409,
      "RESERVATION_LIMIT_REACHED",
    ]);
    expect(answer.body.error.details).toEqual({ limit: 1 });
  });

  test("of a removed guest disappear with them", async () => {
    const room = await openRoom();
    const [ana, ben] = [
      await addGuest(room, "Ana"),
      await addGuest(room, "Ben"),
    ];
    await reserve(room, ana, 0);
    await reserve(room, ben, 1);
    await room.tv.command("DELETE", `${room.path}/members/${ana.memberId}`);
    expect(await titles(room)).toEqual([songs[1]!.title]);
  });

  test("cannot be reached through another room", async () => {
    const [room, other] = [await openRoom(), await openRoom()];
    const mine = await reserve(room, room.tv, 0);
    const path = `${other.path}/queue/${mine.body.data.itemId}`;
    expect((await other.tv.command("DELETE", path)).code).toBe("NOT_FOUND");
    expect(
      (await other.tv.command("POST", `${path}/move`, { afterItemId: null }))
        .code,
    ).toBe("NOT_FOUND");
  });
});

// REPEAT=99 runs each of these a hundred times.
describe(
  "at the same moment",
  { repeats: Number(process.env.REPEAT ?? 0) },
  () => {
    test(
      "30 reservations get 30 places in a row",
      { timeout: 60_000 },
      async () => {
        const room = await openRoom();
        const guests = await times(10, (n) => addGuest(room, `Guest ${n}`));
        const answers = await times(30, (n) =>
          reserve(room, guests[n % 10]!, n),
        );
        expect(count(answers, "OK")).toBe(30);
        expect(
          answers.map((a) => a.body.data.position).sort((a, b) => a - b),
        ).toEqual(Array.from({ length: 30 }, (_, n) => n + 1));
        // The order everyone sees is the order in which people were told.
        const told = [...answers]
          .sort((a, b) => a.body.data.position - b.body.data.position)
          .map((a) => a.body.data.itemId);
        expect((await look(room)).queue.map((item) => item.id)).toEqual(told);
      },
    );

    test("ten people want one song: one gets it", async () => {
      const room = await openRoom();
      const guests = await times(10, (n) => addGuest(room, `Guest ${n}`));
      const answers = await Promise.all(
        guests.map((guest) => reserve(room, guest, 0)),
      );
      expect([count(answers, "OK"), count(answers, "DUPLICATE_SONG")]).toEqual([
        1, 9,
      ]);
    });

    test("one guest sends ten songs: the limit holds", async () => {
      const room = await openRoom();
      const guest = await addGuest(room);
      const answers = await times(10, (n) => reserve(room, guest, n));
      expect([
        count(answers, "OK"),
        count(answers, "RESERVATION_LIMIT_REACHED"),
      ]).toEqual([3, 7]);
    });

    test("the same request ten times adds one song", async () => {
      const room = await openRoom();
      const guest = await addGuest(room);
      const id = randomUUID();
      const answers = await times(10, () => reserve(room, guest, 0, id));
      expect(count(answers, "OK")).toBe(10);
      expect(new Set(answers.map((a) => a.body.data.itemId)).size).toBe(1);
      expect(await titles(room)).toHaveLength(1);
    });

    test("nothing is accepted after the host locks reservations", async () => {
      const room = await openRoom();
      const guests = await times(8, (n) => addGuest(room, `Guest ${n}`));
      const [lock, ...answers] = await Promise.all([
        room.tv.command("PATCH", room.path, { reservationsLocked: true }),
        ...guests.map((guest, n) => reserve(room, guest, n)),
      ]);
      for (const answer of answers) {
        const before =
          answer.code === "OK" && answer.body.revision < lock.body.revision;
        expect(before || answer.code === "RESERVATIONS_LOCKED").toBe(true);
      }
    });

    test("two hosts reorder while guests cancel, and the queue stays whole", async () => {
      const room = await openRoom();
      const host = await addHost(room);
      const guest = await addGuest(room);
      const own = await times(3, (n) => reserve(room, guest, n));
      const others: string[] = [];
      for (let n = 3; n < 9; n++)
        others.push((await reserve(room, room.tv, n)).body.data.itemId);
      await Promise.all([
        ...others.map((id) =>
          host.command("POST", `${room.path}/queue/${id}/move`, {
            afterItemId: null,
          }),
        ),
        ...others.map((id, n) =>
          room.tv.command("POST", `${room.path}/queue/${id}/move`, {
            afterItemId: others[(n + 1) % 6],
          }),
        ),
        ...own.map((a) =>
          guest.command("DELETE", `${room.path}/queue/${a.body.data.itemId}`),
        ),
      ]);
      const { queue } = await look(room);
      expect(queue.map((item) => item.id).sort()).toEqual([...others].sort());
    });

    test("the song ends, the host skips and the TV repeats itself: one step", async () => {
      const room = await openRoom();
      const host = await addHost(room);
      for (let n = 0; n < 5; n++) await reserve(room, room.tv, n);
      const { playbackId } = (await advance(room, room.tv, "start", null)).body
        .data;
      const answers = await Promise.all([
        advance(room, room.tv, "completed", playbackId),
        advance(room, host, "skipped", playbackId),
        advance(room, room.tv, "completed", playbackId),
        advance(room, host, "skipped", playbackId),
      ]);
      expect(count(answers, "OK")).toBe(4);
      expect(answers.filter((a) => a.body.data.changed)).toHaveLength(1);
      // Everyone is told the same new song.
      expect(new Set(answers.map((a) => a.body.data.playbackId)).size).toBe(1);
      const { queue, playback } = await look(room);
      expect(playback.item!.song.title).toBe(songs[1]!.title);
      expect(queue).toHaveLength(3);
    });
  },
);

describe("playing", () => {
  test("a whole evening, in order", async () => {
    const room = await openRoom();
    const host = await addHost(room, "Jun");
    const guest = await addGuest(room, "Ana");
    await reserve(room, guest, 0);
    await reserve(room, host, 1);
    const last = await reserve(room, guest, 2);
    await host.command(
      "POST",
      `${room.path}/queue/${last.body.data.itemId}/move`,
      { afterItemId: null },
    );

    const heard: string[] = [];
    let current = (await advance(room, room.tv, "start", null)).body.data
      .playbackId;
    while (current) {
      const { playback } = await look(room);
      expect(playback.playbackId).toBe(current);
      heard.push(`${playback.item!.singerName}: ${playback.item!.song.title}`);
      current = (
        await advance(room, room.tv, "completed", current, {
          playedMs: 200_000,
        })
      ).body.data.playbackId;
    }
    expect(heard).toEqual([
      `Ana: ${songs[2]!.title}`,
      `Ana: ${songs[0]!.title}`,
      `Jun: ${songs[1]!.title}`,
    ]);
    const { playback, queue } = await look(room);
    expect(playback).toMatchObject({
      playbackId: null,
      item: null,
      stalled: false,
      problem: null,
    });
    expect(queue).toEqual([]);
  });

  test("three failures stop the queue until a host goes on", async () => {
    const room = await openRoom();
    const host = await addHost(room);
    for (let n = 0; n < 5; n++) await reserve(room, room.tv, n);
    let current = (await advance(room, room.tv, "start", null)).body.data
      .playbackId;
    for (let n = 0; n < 3; n++) {
      current = (await advance(room, room.tv, "failed", current)).body.data
        .playbackId;
    }
    const stopped = await look(room);
    expect(stopped.playback).toMatchObject({
      playbackId: null,
      item: null,
      stalled: true,
      problem: { title: songs[2]!.title, reason: "playback" },
    });
    expect(stopped.queue).toHaveLength(2);
    expect((await advance(room, room.tv, "start", null)).code).toBe(
      "PLAYBACK_STALLED",
    );
    expect((await advance(room, host, "resume", null)).body.data.changed).toBe(
      true,
    );
    expect((await look(room)).playback).toMatchObject({
      stalled: false,
      problem: null,
    });
  });

  test("wrong moments are refused plainly", async () => {
    const room = await openRoom();
    const host = await addHost(room);
    expect((await advance(room, host, "skipped", null)).code).toBe(
      "NOTHING_PLAYING",
    );
    expect((await advance(room, host, "completed", null)).code).toBe(
      "DISPLAY_ONLY",
    );
    const idle = await advance(room, room.tv, "start", null);
    expect(idle.body.data).toEqual({ changed: false, playbackId: null });
    await reserve(room, room.tv, 0);
    const { playbackId } = (await advance(room, room.tv, "start", null)).body
      .data;
    expect((await advance(room, room.tv, "start", playbackId)).code).toBe(
      "ALREADY_PLAYING",
    );
    expect((await advance(room, room.tv, "stop", playbackId)).code).toBe(
      "INVALID_INPUT",
    );
  });
});
