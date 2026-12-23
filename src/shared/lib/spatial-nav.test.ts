// @vitest-environment node
import { expect, test } from "vitest";
import { pickNext, type Box } from "./spatial-nav";

const at = (column: number, row: number): Box => ({
  left: column * 200,
  top: row * 100,
  width: 180,
  height: 80,
});

const grid = [at(0, 0), at(1, 0), at(0, 1), at(1, 1)];

test.each([
  ["right", 1],
  ["down", 2],
  ["left", -1],
  ["up", -1],
] as const)("from the top left, %s goes to %i", (direction, expected) => {
  expect(pickNext(at(0, 0), grid, direction)).toBe(expected);
});

test("prefers the same column over a nearer diagonal", () => {
  expect(pickNext(at(0, 0), [at(1, 1), at(0, 2)], "down")).toBe(1);
});

test("still reaches a diagonal when it is the only way", () => {
  expect(pickNext(at(0, 0), [at(2, 1)], "down")).toBe(0);
});
