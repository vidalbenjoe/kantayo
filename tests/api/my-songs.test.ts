import { beforeAll, expect, test } from "vitest";
import type { MySongs, Song } from "@/shared/contracts/catalog";
import type { AdvanceResult } from "@/shared/contracts/queue";
import { addGuest, openRoom, Person, someSongs } from "./client";

let songs: Song[];
beforeAll(async () => {
  songs = await someSongs(4);
});
const titles = async (person: Person, list: "favorites" | "recent") =>
  (await person.call<MySongs>("GET", `/me/${list}`)).body.data.songs.map(
    ({ title }) => title,
  );

test("favourites are kept per person, and saving twice is harmless", async () => {
  const [ana, ben] = await Promise.all([Person.create(), Person.create()]);
  const [one, two] = songs as [Song, Song];
  await ana.command("PUT", `/me/favorites/${one.id}`);
  await Promise.all(
    [1, 2, 3].map(() => ana.command("PUT", `/me/favorites/${two.id}`)),
  );
  expect(await titles(ana, "favorites")).toEqual([two.title, one.title]);
  expect(await titles(ben, "favorites")).toEqual([]);

  for (let n = 0; n < 2; n++) {
    const answer = await ana.command("DELETE", `/me/favorites/${two.id}`);
    expect(answer.code).toBe("OK");
  }
  expect(await titles(ana, "favorites")).toEqual([one.title]);
});

test("only a real song can be saved", async () => {
  const ana = await Person.create();
  const wrong = await ana.command("PUT", "/me/favorites/not-an-id");
  expect(wrong.status).toBeGreaterThanOrEqual(400);
  const unknown = await ana.command(
    "PUT",
    `/me/favorites/${crypto.randomUUID()}`,
  );
  expect(unknown.code).toBe("SONG_UNAVAILABLE");
});

test("recently sung: own songs only, the latest first, each once", async () => {
  const room = await openRoom();
  const ana = await addGuest(room, "Ana");
  const ben = await addGuest(room, "Ben");
  const reserve = (person: Person, song: Song) =>
    person.command("POST", `${room.path}/queue`, { songId: song.id });
  await reserve(ana, songs[0]!);
  await reserve(ben, songs[1]!);
  await reserve(ana, songs[2]!);
  let playing: string | null = null;
  for (const reason of ["start", "completed", "completed"]) {
    const answer: { body: { data: AdvanceResult } } = await room.tv.command(
      "POST",
      `${room.path}/playback/advance`,
      { reason, expectedPlaybackId: playing, leaseId: room.leaseId },
    );
    playing = answer.body.data.playbackId;
  }
  // The third song is still being sung.
  expect(await titles(ana, "recent")).toEqual([songs[0]!.title]);
  await room.tv.command("POST", `${room.path}/playback/advance`, {
    reason: "completed",
    expectedPlaybackId: playing,
    leaseId: room.leaseId,
  });
  expect(await titles(ana, "recent")).toEqual([
    songs[2]!.title,
    songs[0]!.title,
  ]);
  expect(await titles(ben, "recent")).toEqual([songs[1]!.title]);
});
