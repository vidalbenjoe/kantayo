import type { QueueItem } from "@/shared/contracts/queue";

/** 1 becomes "Next", 2 becomes "2nd in line". */
export function describePlace(position: number) {
  if (position === 1) return "Next";
  const tens = position % 100;
  const ending =
    tens >= 11 && tens <= 13
      ? "th"
      : (["th", "st", "nd", "rd"][position % 10] ?? "th");
  return `${position}${ending} in line`;
}

/** Which song to follow when moving one place up or down. Null means first. */
export function neighbourFor(
  queue: QueueItem[],
  index: number,
  direction: "up" | "down",
) {
  const neighbour = queue[direction === "up" ? index - 2 : index + 1];
  return neighbour?.id ?? null;
}
