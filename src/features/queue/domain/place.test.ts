// @vitest-environment node
import { expect, test } from "vitest";
import type { QueueItem } from "@/shared/contracts/queue";
import { describePlace, neighbourFor } from "./place";

test.each([
  [1, "Next"],
  [2, "2nd in line"],
  [3, "3rd in line"],
  [4, "4th in line"],
  [11, "11th in line"],
  [12, "12th in line"],
  [13, "13th in line"],
  [21, "21st in line"],
  [112, "112th in line"],
])("%i is %s", (position, text) => expect(describePlace(position)).toBe(text));

const queue = ["a", "b", "c"].map((id) => ({ id }) as QueueItem);

test.each([
  [1, "up", null],
  [2, "up", "a"],
  [0, "down", "b"],
  [1, "down", "c"],
] as const)("song %i moves %s after %s", (index, direction, after) => {
  expect(neighbourFor(queue, index, direction)).toBe(after);
});
