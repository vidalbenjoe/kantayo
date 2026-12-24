import { expect, test } from "vitest";
import type { PlaybackState, QueueItem } from "@/shared/contracts/queue";
import { turnOf } from "./turn";

const me = { memberId: "me", role: "guest" as const, displayName: "Ana" };
const item = (id: string, memberId: string) =>
  ({ id, memberId, song: { title: `Song ${id}` } }) as QueueItem;
const turn = (now: QueueItem | null, ...queue: QueueItem[]) =>
  turnOf({ me, queue, playback: { item: now } as PlaybackState });

test("says when it is my turn, and when I am next", () => {
  expect(turn(item("1", "me"), item("2", "me"))).toEqual({
    when: "now",
    title: "Song 1",
    id: "now 1",
  });
  expect(turn(item("1", "ben"), item("2", "me"))).toEqual({
    when: "next",
    title: "Song 2",
    id: "next 2",
  });
});

test("stays quiet otherwise", () => {
  expect(turn(item("1", "ben"), item("2", "cid"), item("3", "me"))).toBeNull();
  expect(turn(null)).toBeNull();
  // Nothing plays yet, so the first song starts at once and is "now" instead.
  expect(turn(null, item("1", "me"))).toBeNull();
});
