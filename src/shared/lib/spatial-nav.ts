export type Direction = "up" | "down" | "left" | "right";
export type Box = { left: number; top: number; width: number; height: number };

const centre = (box: Box) => ({
  x: box.left + box.width / 2,
  y: box.top + box.height / 2,
});

/**
 * Picks where an arrow key should move focus. Returns the index of the best
 * candidate, or -1 when nothing lies in that direction. Sideways distance
 * counts double, so focus prefers staying in its row or column.
 */
export function pickNext(from: Box, candidates: Box[], direction: Direction) {
  const start = centre(from);
  let best = -1;
  let bestScore = Infinity;

  candidates.forEach((box, index) => {
    const end = centre(box);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const forward = { up: -dy, down: dy, left: -dx, right: dx }[direction];
    const sideways = Math.abs(
      direction === "up" || direction === "down" ? dx : dy,
    );
    if (forward <= 1) return;
    const score = forward + sideways * 2;
    if (score < bestScore) {
      best = index;
      bestScore = score;
    }
  });

  return best;
}
