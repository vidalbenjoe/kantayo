// Old browsers have these only under other names, or not at all.
type OldDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => void;
};
type OldElement = HTMLElement & { webkitRequestFullscreen?: () => void };

const page = document as OldDocument;
const root = document.documentElement as OldElement;

export const canFullScreen = Boolean(
  root.requestFullscreen ?? root.webkitRequestFullscreen,
);
export const isFullScreen = () =>
  Boolean(page.fullscreenElement ?? page.webkitFullscreenElement);

/** Works only while somebody is pressing something. */
export function toggleFullScreen() {
  if (isFullScreen()) {
    if (page.exitFullscreen) void page.exitFullscreen();
    else page.webkitExitFullscreen?.();
  } else if (root.requestFullscreen) {
    root.requestFullscreen().catch(() => {});
  } else {
    root.webkitRequestFullscreen?.();
  }
}

export function onFullScreenChange(listener: () => void) {
  document.addEventListener("fullscreenchange", listener);
  document.addEventListener("webkitfullscreenchange", listener);
}

type WakeLock = { release: () => Promise<void> };
let lock: Promise<WakeLock> | null = null;

/** Keeps a laptop from sleeping during a song. TVs do not need it. */
export function keepAwake(awake: boolean) {
  const { wakeLock } = navigator as unknown as {
    wakeLock?: { request: (kind: "screen") => Promise<WakeLock> };
  };
  if (!wakeLock) return;
  if (awake && !lock) {
    lock = wakeLock.request("screen");
    // Refused, for example on battery saving. Nothing depends on it.
    lock.catch(() => (lock = null));
  } else if (!awake && lock) {
    lock.then(
      (held) => held.release(),
      () => {},
    );
    lock = null;
  }
}
// The browser drops the lock when the page is hidden.
document.addEventListener("visibilitychange", () => {
  if (document.hidden) lock = null;
});
