import type { CreateEngine } from "@/features/playback/domain/engine";

// One element for every song: a browser that has once allowed it to play sound
// keeps allowing it.
const video = document.createElement("video");
video.setAttribute("playsinline", "");
video.preload = "auto";
video.tabIndex = -1;

/** MP4 and WebM files with the lyrics in the picture. */
export const createFileVideoEngine =
  (stage: HTMLElement): CreateEngine =>
  (media, onEvent) => {
    if (media.kind !== "file-video") throw new Error("Not a video file");
    const { url } = media;
    const listeners: [string, () => void][] = [];
    const on = (name: string, listener: () => void) => {
      video.addEventListener(name, listener);
      listeners.push([name, listener]);
    };

    return {
      capabilities: { volume: true },
      load(startMs) {
        stage.appendChild(video);
        return new Promise((resolve, reject) => {
          on("loadedmetadata", () => {
            if (startMs > 0) video.currentTime = startMs / 1000;
          });
          let ready = false;
          on("canplay", () => {
            ready = true;
            resolve();
          });
          on("error", () => {
            if (ready) onEvent({ type: "error" });
            else reject(new Error("The video could not be loaded"));
          });
          on("playing", () => onEvent({ type: "playing" }));
          // Browsers also pause at the very end, which is not a pause.
          on("pause", () => video.ended || onEvent({ type: "paused" }));
          on("waiting", () => onEvent({ type: "buffering" }));
          on("ended", () => onEvent({ type: "ended" }));
          video.src = url;
          video.load();
        });
      },
      play() {
        // Very old browsers may return nothing here.
        const started = video.play() as Promise<void> | undefined;
        started?.catch((error: Error) => {
          if (error.name === "NotAllowedError") onEvent({ type: "blocked" });
          // Interrupted by a pause or the next song, which is fine.
          else if (error.name !== "AbortError") onEvent({ type: "error" });
        });
      },
      pause: () => video.pause(),
      seek(positionMs) {
        video.currentTime = positionMs / 1000;
      },
      setVolume(volume, muted) {
        video.volume = volume / 100;
        video.muted = muted;
      },
      getPositionMs: () => video.currentTime * 1000,
      dispose() {
        for (const [name, listener] of listeners) {
          video.removeEventListener(name, listener);
        }
        video.pause();
        video.removeAttribute("src");
        video.load();
        video.remove();
      },
    };
  };
