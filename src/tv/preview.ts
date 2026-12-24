import type { PlaybackEngine } from "@/features/playback/domain/engine";
import type { PlayableDescriptor } from "@/shared/contracts/player";
import { button, h } from "./dom";
import { engineFor } from "./player";

const clock = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${`0${seconds % 60}`.slice(-2)}`;
};

/**
 * Shows one song to an admin, exactly as a TV would play it. The admin page
 * puts this page in a frame and sends it what to play.
 */
export function startPreview(stage: HTMLElement, app: HTMLElement) {
  const createEngine = engineFor(stage);
  let engine: PlaybackEngine | null = null;
  let isPlaying = false;
  const status = h("span", "", "Loading…");
  const toggle = button("Play", () =>
    isPlaying ? engine?.pause() : engine?.play(),
  );
  // A press before the song is there would be lost.
  toggle.disabled = true;
  const jump = (ms: number) => () =>
    engine?.seek(Math.max(0, engine.getPositionMs() + ms));
  const bar = h(
    "div",
    "preview-bar",
    toggle,
    button("Back 10 s", jump(-10_000)),
    button("Forward 10 s", jump(10_000)),
    status,
  );
  // Not "main": the admin page around this frame has one already.
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Preview controls");
  app.appendChild(bar);
  document.body.classList.add("has-picture", "previewing");

  window.addEventListener("message", ({ origin, source, data }) => {
    if (origin !== location.origin || source !== parent) return;
    const media = (data as { preview?: PlayableDescriptor }).preview;
    if (!media) return;
    engine?.dispose();
    isPlaying = false;
    toggle.disabled = true;
    const mine = createEngine(media, (event) => {
      if (engine !== mine) return;
      isPlaying = event.type === "playing" || event.type === "buffering";
      toggle.textContent = isPlaying ? "Pause" : "Play";
      if (event.type === "error") status.textContent = "It cannot be played.";
    });
    engine = mine;
    mine.load(0).then(
      () => {
        if (engine !== mine) return;
        toggle.disabled = false;
        status.textContent = clock(0);
      },
      () => (status.textContent = "It cannot be played."),
    );
  });
  setInterval(() => {
    if (engine && isPlaying) status.textContent = clock(engine.getPositionMs());
  }, 250);
  parent.postMessage("preview-ready", location.origin);
}
