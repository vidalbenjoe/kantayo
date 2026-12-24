import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, test } from "vitest";
import type { Song, SongPage } from "@/shared/contracts/catalog";
import type {
  PlayableDescriptor,
  PlayerClaim,
} from "@/shared/contracts/player";
import type { AdvanceResult } from "@/shared/contracts/queue";
import {
  addGuest,
  addHost,
  openRoom,
  someSongs,
  type Person,
  type Room,
} from "./client";
import { baseUrl } from "./server";

let songs: Song[];
beforeAll(async () => {
  songs = await someSongs(30);
});

const look = async (room: Room) =>
  (await room.tv.snapshot(room.sessionId, "display")).playback;
const claim = (room: Room, leaseId: string, takeover: boolean) =>
  room.tv.command<PlayerClaim>("POST", `${room.path}/player/claim`, {
    leaseId,
    takeover,
  });
const report = (
  room: Room,
  playbackId: string | null,
  status: string,
  positionMs: number,
  leaseId = room.leaseId,
) =>
  room.tv.call("POST", `${room.path}/player/report`, {
    leaseId,
    playbackId,
    status,
    positionMs,
  });
const control = (room: Room, person: Person, body: object) =>
  person.command<{ changed: boolean }>(
    "POST",
    `${room.path}/playback/control`,
    body,
  );
const media = (room: Room, playbackId: string, leaseId = room.leaseId) =>
  room.tv.call<PlayableDescriptor>(
    "GET",
    `${room.path}/player/media?leaseId=${leaseId}&playbackId=${playbackId}`,
  );

async function playing(count = 1) {
  const room = await openRoom();
  for (let n = 0; n < count; n++) {
    await room.tv.command("POST", `${room.path}/queue`, {
      songId: songs[n]!.id,
    });
  }
  const answer = await room.tv.command<AdvanceResult>(
    "POST",
    `${room.path}/playback/advance`,
    {
      reason: "start",
      expectedPlaybackId: null,
      leaseId: room.leaseId,
    },
  );
  return { room, playbackId: answer.body.data.playbackId! };
}

describe("the one screen that plays", () => {
  test("a second tab must ask before it takes over", async () => {
    const { room, playbackId } = await playing();
    const second = randomUUID();
    expect((await claim(room, second, false)).body.data.granted).toBe(false);
    expect((await report(room, playbackId, "playing", 0)).code).toBe("OK");

    const before = (await look(room)).playerEpoch;
    expect((await claim(room, second, true)).body.data.granted).toBe(true);
    expect((await look(room)).playerEpoch).toBe(before + 1);
    // The first one can no longer report, fetch media or move the queue on.
    const late = await Promise.all([
      report(room, playbackId, "playing", 5000),
      media(room, playbackId),
      room.tv.command("POST", `${room.path}/playback/advance`, {
        reason: "completed",
        expectedPlaybackId: playbackId,
        leaseId: room.leaseId,
      }),
    ]);
    expect(late.map((answer) => answer.code)).toEqual([
      "LEASE_LOST",
      "LEASE_LOST",
      "LEASE_LOST",
    ]);
    expect((await look(room)).playbackId).toBe(playbackId);
  });

  test("the same tab may claim again, for example after a refresh", async () => {
    const { room } = await playing();
    const before = (await look(room)).playerEpoch;
    expect((await claim(room, room.leaseId, false)).body.data).toEqual({
      granted: true,
      epoch: before,
    });
  });

  test("when several tabs want to take over at once, one plays", async () => {
    const { room, playbackId } = await playing();
    const leases = Array.from({ length: 6 }, () => randomUUID());
    await Promise.all(leases.map((lease) => claim(room, lease, true)));
    const answers = await Promise.all(
      leases.map((lease) => report(room, playbackId, "playing", 0, lease)),
    );
    expect(answers.filter((answer) => answer.code === "OK")).toHaveLength(1);
  });
});

describe("media", () => {
  test("of a YouTube song is only the number of its video", async () => {
    const room = await openRoom();
    const videoId = "M7lc1UVf-VE";
    const found = await room.tv.call<Song>(
      "POST",
      `${room.path}/youtube-songs`,
      { videoId },
    );
    expect(found.body.data).toMatchObject({
      isYouTube: true,
      durationMs: null,
    });
    const query = await room.tv.call<SongPage>("GET", "/songs?q=youtube");
    expect(query.body.data.songs[0]!.id).toBe(found.body.data.id);
    await room.tv.command("POST", `${room.path}/queue`, {
      songId: found.body.data.id,
    });
    const started = await room.tv.command<AdvanceResult>(
      "POST",
      `${room.path}/playback/advance`,
      { reason: "start", expectedPlaybackId: null, leaseId: room.leaseId },
    );
    const answer = await media(room, started.body.data.playbackId!);
    expect(answer.body.data).toEqual({ kind: "youtube", videoId });
  });

  test("of YouTube needs a proper video id", async () => {
    const room = await openRoom();
    for (const videoId of ["short", '"><script>x', "../../watch"]) {
      const answer = await room.tv.call("POST", `${room.path}/youtube-songs`, {
        videoId,
      });
      expect(answer.code).toBe("INVALID_INPUT");
    }
  });

  test("of a native song is music, lyrics and a background", async () => {
    const room = await openRoom();
    const { body } = await room.tv.call<SongPage>("GET", "/songs?q=yugyog");
    await room.tv.command("POST", `${room.path}/queue`, {
      songId: body.data.songs[0]!.id,
    });
    const started = await room.tv.command<AdvanceResult>(
      "POST",
      `${room.path}/playback/advance`,
      { reason: "start", expectedPlaybackId: null, leaseId: room.leaseId },
    );
    const answer = await media(room, started.body.data.playbackId!);
    const found = answer.body.data;
    if (found.kind !== "native-audio") throw new Error(found.kind);
    expect(found).toMatchObject({ mimeType: "audio/mpeg", lyricsOffsetMs: 0 });
    expect(found.lyrics.granularity).toBe("syllable");
    expect(found.lyrics.lines[0]!.text).toBe("Yugyog sa sala");
    expect(found.background!.kind).toBe("video");
    for (const url of [found.url, found.background!.url]) {
      const address = new URL(url, baseUrl);
      expect((await fetch(address)).ok).toBe(true);
      address.searchParams.delete("token");
      expect((await fetch(address)).ok).toBe(false);
    }
  });

  test("comes from private storage through an address that expires", async () => {
    const { room, playbackId } = await playing();
    const answer = await media(room, playbackId);
    const found = answer.body.data;
    if (found.kind !== "file-video") throw new Error(found.kind);
    const address = new URL(found.url, baseUrl);
    const part = await fetch(address, { headers: { range: "bytes=0-99" } });
    // Seeking and old TVs both need partial answers.
    expect([part.status, (await part.arrayBuffer()).byteLength]).toEqual([
      206, 100,
    ]);
    expect(answer.headers.get("cache-control")).toBe("no-store");

    const { exp } = JSON.parse(
      Buffer.from(
        address.searchParams.get("token")!.split(".")[1]!,
        "base64url",
      ).toString(),
    ) as { exp: number };
    expect(exp * 1000 - Date.now()).toBeLessThan(35 * 60_000);

    address.searchParams.delete("token");
    expect((await fetch(address)).ok).toBe(false);
  });

  test("is only for the song that plays now", async () => {
    const { room, playbackId } = await playing(2);
    await room.tv.command("POST", `${room.path}/playback/advance`, {
      reason: "skipped",
      expectedPlaybackId: playbackId,
    });
    expect((await media(room, playbackId)).code).toBe("SONG_UNAVAILABLE");
  });
});

describe("control", () => {
  test("says what the host wants, and the TV says what it does", async () => {
    const { room, playbackId } = await playing();
    const host = await addHost(room);
    await report(room, playbackId, "playing", 1000);
    await control(room, host, { action: "pause", playbackId });
    expect(await look(room)).toMatchObject({
      desiredStatus: "paused",
      reportedStatus: "playing",
    });
    await report(room, playbackId, "paused", 2500);
    expect(await look(room)).toMatchObject({
      reportedStatus: "paused",
      positionMs: 2500,
      playerOnline: true,
    });
    await control(room, host, { action: "restart", playbackId });
    expect(await look(room)).toMatchObject({
      desiredStatus: "playing",
      seekToMs: 0,
      seekSeq: 1,
    });
    await control(room, host, { action: "seek", playbackId, positionMs: 9000 });
    expect(await look(room)).toMatchObject({ seekToMs: 9000, seekSeq: 2 });
  });

  test("volume stays from song to song, a pause does not", async () => {
    const { room, playbackId } = await playing(2);
    await control(room, room.tv, { action: "setVolume", volume: 35 });
    await control(room, room.tv, { action: "mute" });
    await control(room, room.tv, { action: "pause", playbackId });
    await report(room, playbackId, "paused", 4000);
    await room.tv.command("POST", `${room.path}/playback/advance`, {
      reason: "skipped",
      expectedPlaybackId: playbackId,
    });
    expect(await look(room)).toMatchObject({
      volume: 35,
      muted: true,
      desiredStatus: "playing",
      reportedStatus: "loading",
      positionMs: 0,
    });
    await control(room, room.tv, { action: "setVolume", volume: 50 });
    expect(await look(room)).toMatchObject({ volume: 50, muted: false });
  });

  test("a late restart does not restart the next song", async () => {
    const { room, playbackId } = await playing(2);
    await room.tv.command("POST", `${room.path}/playback/advance`, {
      reason: "skipped",
      expectedPlaybackId: playbackId,
    });
    const late = await control(room, room.tv, {
      action: "restart",
      playbackId,
    });
    expect([late.code, late.body.data.changed]).toEqual(["OK", false]);
    expect((await look(room)).seekSeq).toBe(0);
  });

  test.each([
    [
      "pausing nothing",
      { action: "pause", playbackId: randomUUID() },
      "NOTHING_PLAYING",
    ],
    ["too loud", { action: "setVolume", volume: 101 }, "INVALID_INPUT"],
    ["an unknown wish", { action: "explode" }, "INVALID_INPUT"],
    [
      "a seek to nowhere",
      { action: "seek", playbackId: randomUUID(), positionMs: -1 },
      "INVALID_INPUT",
    ],
  ])("%s is refused", async (_, body, code) => {
    const room = await openRoom();
    expect((await control(room, room.tv, body)).code).toBe(code);
  });
});

test("reports about an earlier song change nothing", async () => {
  const { room, playbackId } = await playing(2);
  await room.tv.command("POST", `${room.path}/playback/advance`, {
    reason: "skipped",
    expectedPlaybackId: playbackId,
  });
  await report(room, playbackId, "paused", 99_000);
  expect(await look(room)).toMatchObject({
    reportedStatus: "loading",
    positionMs: 0,
  });
});

test("only changes are announced, not every position", async () => {
  const { room, playbackId } = await playing();
  const guest = await addGuest(room);
  await report(room, playbackId, "playing", 0);
  const first = await guest.call("GET", `${room.path}/snapshot`);
  for (let n = 0; n < 5; n++)
    await report(room, playbackId, "playing", 100 * n);
  const second = await guest.call("GET", `${room.path}/snapshot`);
  expect(second.body.revision).toBe(first.body.revision);
  await report(room, playbackId, "playing", 60_000);
  const third = await guest.call("GET", `${room.path}/snapshot`);
  expect(third.body.revision).toBe(first.body.revision + 1);
});
