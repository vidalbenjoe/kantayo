/** No browser goes this long between updates while it really plays. */
const longestGuessMs = 500;
/** A bigger difference is a jump, and must be followed at once. */
const jumpMs = 80;

/**
 * Some browsers update the position only ten times a second. This fills in the
 * moments between, so that the colour moves evenly. The media stays in charge:
 * the guess starts again from every new position it gives.
 */
export function createSmoothClock() {
  let raw = -1;
  let rawAt = 0;
  let shown = 0;
  let shownAt: number | null = null;

  return function read(positionMs: number, isPlaying: boolean, now: number) {
    if (positionMs !== raw || !isPlaying) {
      raw = positionMs;
      rawAt = now;
    }
    const best = raw + Math.min(longestGuessMs, now - rawAt);
    const steady = shownAt === null ? best : shown + (now - shownAt);
    const wrong = best - steady;
    if (!isPlaying || shownAt === null || Math.abs(wrong) > jumpMs) {
      shown = best;
    } else {
      // Small differences are the browser's coarseness. Close them gently, and
      // never move backwards.
      shown = Math.max(
        shown,
        Math.min(steady + wrong / 10, raw + longestGuessMs),
      );
    }
    shownAt = isPlaying ? now : null;
    return shown;
  };
}
