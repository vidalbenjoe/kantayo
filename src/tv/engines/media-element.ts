import type {
  EngineEvent,
  PlaybackEngine,
} from "@/features/playback/domain/engine";

// One element for every song, with or without a picture: a browser that has once
// allowed it to play sound keeps allowing it.
const element = document.createElement("video");
element.className = "main-media";
element.setAttribute("playsinline", "");
element.preload = "auto";
element.tabIndex = -1;

/** Plays one file in the browser's own player. */
export function playFile(
  stage: HTMLElement,
  url: string,
  onEvent: (event: EngineEvent) => void,
): PlaybackEngine {
  const listeners: [string, () => void][] = [];
  const on = (name: string, listener: () => void) => {
    element.addEventListener(name, listener);
    listeners.push([name, listener]);
  };

  return {
    capabilities: { volume: true },
    load(startMs) {
      stage.appendChild(element);
      return new Promise((resolve, reject) => {
        on("loadedmetadata", () => {
          if (startMs > 0) element.currentTime = startMs / 1000;
        });
        let ready = false;
        on("canplay", () => {
          ready = true;
          resolve();
        });
        on("error", () => {
          if (ready) onEvent({ type: "error" });
          else reject(new Error("The file could not be loaded"));
        });
        on("playing", () => onEvent({ type: "playing" }));
        // Browsers also pause at the very end, which is not a pause.
        on("pause", () => element.ended || onEvent({ type: "paused" }));
        on("waiting", () => onEvent({ type: "buffering" }));
        on("ended", () => onEvent({ type: "ended" }));
        element.src = url;
        element.load();
      });
    },
    play() {
      // Very old browsers may return nothing here.
      const started = element.play() as Promise<void> | undefined;
      started?.catch((error: Error) => {
        if (error.name === "NotAllowedError") onEvent({ type: "blocked" });
        // Interrupted by a pause or the next song, which is fine.
        else if (error.name !== "AbortError") onEvent({ type: "error" });
      });
    },
    pause: () => element.pause(),
    seek(positionMs) {
      element.currentTime = positionMs / 1000;
    },
    setVolume(volume, muted) {
      element.volume = volume / 100;
      element.muted = muted;
    },
    getPositionMs: () => element.currentTime * 1000,
    dispose() {
      for (const [name, listener] of listeners) {
        element.removeEventListener(name, listener);
      }
      element.pause();
      element.removeAttribute("src");
      element.load();
      element.remove();
    },
  };
}
