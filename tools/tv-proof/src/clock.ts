/**
 * Turns a media position that moves in coarse steps into a smooth one.
 * See docs/lyrics-engine-design.md section 4.
 */
export function createSmoothClock() {
  let lastRaw = -1;
  let lastRawAt = 0;
  let shown = 0;

  return (rawMs: number, nowMs: number, playing: boolean) => {
    if (rawMs !== lastRaw) {
      lastRaw = rawMs;
      lastRawAt = nowMs;
    }
    const estimate = playing ? rawMs + Math.min(500, nowMs - lastRawAt) : rawMs;
    // Never step backwards for small corrections; it makes the fill shiver.
    const drift = estimate - shown;
    shown = drift < 0 && drift > -80 && playing ? shown : estimate;
    return shown;
  };
}
