import type { PlayerView } from "@/features/playback/domain/player-controller";
import type { PlaybackState, QueueItem } from "@/shared/contracts/queue";
import { button, h } from "./dom";
import { focusFirst } from "./remote";
import {
  canFullScreen,
  isFullScreen,
  onFullScreenChange,
  toggleFullScreen,
} from "./screen-features";

export type PlayerActions = {
  control: (action: string, value?: object) => Promise<unknown>;
  skip: () => Promise<unknown>;
  unblock: () => void;
  openMenu: () => void;
};
export type PlayerScreenState = {
  view: PlayerView;
  playback: PlaybackState;
  queue: QueueItem[];
  pin: string;
  joinAddress: string;
  /** A small QR code, or null when nobody new may join. */
  code: SVGElement | null;
  positionMs: number;
};

const controlsStayMs = 6000;
const introStayMs = 8000;
const nextFromEndMs = 15_000;
const volumeStayMs = 2000;
const volumeStep = 10;

const stateTexts: Partial<Record<PlayerView["phase"], string>> = {
  announcing: "Get ready…",
  waiting: "Loading the song…",
  buffering: "Waiting for the video…",
  paused: "Paused",
};

/** Everything around the video. The video itself lies underneath, in #stage. */
export function createPlayerScreen(actions: PlayerActions) {
  let state: PlayerScreenState | null = null;
  let controlsUntil = 0;
  let introUntil = 0;
  let volumeUntil = 0;
  let shownVolume = "";
  let shownSong = "";

  // The card before a song
  const singer = h("h1", "singer");
  const cardTitle = h("p", "card-title");
  const cardArtist = h("p", "quiet");
  const cardState = h("p", "accent");
  const cardNext = h("ol", "next");
  const cardCode = h("div", "card-code");
  const card = h(
    "div",
    "card",
    h(
      "div",
      "words",
      h("p", "accent", "Up next"),
      singer,
      cardTitle,
      cardArtist,
      cardState,
    ),
    h("div", "side", cardCode, cardNext),
  );

  // Around the video
  const nowTitle = h("span", "now-title");
  const nowSinger = h("span", "quiet");
  const pin = h("p", "pin-chip");
  const bar = h("div", "bar", h("p", "now", nowTitle, nowSinger), pin);
  const middle = h("p", "middle");
  middle.setAttribute("role", "status");
  const unblock = button(
    "Press here to start singing",
    actions.unblock,
    "primary big",
  );
  const upNext = h("p", "up-next");
  const volume = h("p", "volume");
  const nextList = h("ol", "next");

  const playback = () => state!.playback;
  const louder = (step: number) => () =>
    actions.control("setVolume", {
      volume: Math.max(0, Math.min(100, playback().volume + step)),
    });
  const playPause = button("Pause", () =>
    actions.control(playback().desiredStatus === "paused" ? "play" : "pause"),
  );
  const mute = button("Mute", () =>
    actions.control(playback().muted ? "unmute" : "mute"),
  );
  const fullScreen = button("Full screen", toggleFullScreen);
  const quieter = button("Quieter", louder(-volumeStep));
  const moreLoud = button("Louder", louder(volumeStep));
  const controls = h(
    "div",
    "controls",
    playPause,
    button("Restart", () => actions.control("restart")),
    button("Skip", actions.skip),
    quieter,
    moreLoud,
    mute,
    ...(canFullScreen ? [fullScreen] : []),
    button("Menu", actions.openMenu),
  );
  const bottom = h("div", "bottom", upNext, volume, controls, nextList);
  const element = h(
    "main",
    "player",
    card,
    bar,
    h("div", "center", middle, unblock),
    bottom,
  );
  onFullScreenChange(() => draw());

  function openControls() {
    const wasClosed = !controls.classList.contains("open");
    controlsUntil = Date.now() + controlsStayMs;
    draw();
    if (wasClosed) focusFirst();
  }

  function list(target: HTMLElement, items: QueueItem[]) {
    target.textContent = "";
    for (const { song, singerName } of items) {
      target.appendChild(
        h("li", "", song.title, h("span", "quiet", ` · ${singerName}`)),
      );
    }
  }

  /** Shows and hides parts. Runs twice a second, so it only touches classes. */
  function draw() {
    if (!state) return;
    const { view, positionMs } = state;
    const { phase } = view;
    const now = Date.now();
    const isCard = phase === "announcing" || phase === "waiting";
    const needsPerson = phase === "blocked";
    const open =
      !isCard && !needsPerson && (now < controlsUntil || phase === "paused");
    const left = (playback().durationMs ?? Infinity) - positionMs;
    const next = state.queue[0];

    element.classList.toggle("is-card", isCard);
    element.classList.toggle("is-dim", phase === "paused" || needsPerson);
    controls.classList.toggle("open", open);
    bar.classList.toggle("open", open || needsPerson || now < introUntil);
    if (needsPerson !== unblock.classList.contains("open")) {
      unblock.classList.toggle("open", needsPerson);
      // Enter alone must be enough to start the sound.
      if (needsPerson) unblock.focus();
    }
    upNext.classList.toggle(
      "open",
      open || (phase === "playing" && left < nextFromEndMs),
    );
    volume.classList.toggle("open", now < volumeUntil);
    upNext.textContent = next
      ? `Next: ${next.singerName} · ${next.song.title}`
      : "No more songs waiting. Reserve one on your phone!";
    cardState.textContent = isCard ? (stateTexts[phase] ?? "") : "";
    middle.textContent = needsPerson
      ? "Your browser wants a press before it plays sound."
      : phase === "playing" || isCard
        ? ""
        : (stateTexts[phase] ?? "");
    playPause.textContent =
      playback().desiredStatus === "paused" ? "Play" : "Pause";
    mute.textContent = playback().muted ? "Unmute" : "Mute";
    fullScreen.textContent = isFullScreen()
      ? "Leave full screen"
      : "Full screen";
    for (const item of [quieter, moreLoud, mute]) {
      item.style.display = view.canSetVolume ? "" : "none";
    }
  }

  return {
    element,
    openControls,
    /** True when the controls were open, and Back should only close them. */
    closeControls() {
      if (controlsUntil < Date.now()) return false;
      controlsUntil = 0;
      draw();
      return true;
    },
    areControlsOpen: () => controls.classList.contains("open"),
    tick(positionMs: number) {
      if (!state) return;
      state = { ...state, positionMs };
      draw();
    },
    update(next: PlayerScreenState) {
      const before = state;
      state = next;
      const { item } = next.playback;
      if (!item) return;
      if (shownSong !== next.playback.playbackId) {
        shownSong = next.playback.playbackId!;
        controlsUntil = 0;
        singer.textContent = item.singerName;
        cardTitle.textContent = item.song.title;
        cardArtist.textContent = item.song.artist;
        nowTitle.textContent = item.song.title;
        nowSinger.textContent = ` ${item.song.artist} · ${item.singerName}`;
      }
      if (next.view.phase === "playing" && before?.view.phase !== "playing") {
        introUntil = Date.now() + introStayMs;
      }
      const volumeText = next.playback.muted
        ? "Muted"
        : `Volume ${next.playback.volume}%`;
      if (shownVolume && shownVolume !== volumeText) {
        volumeUntil = Date.now() + volumeStayMs;
      }
      shownVolume = volumeText;
      volume.textContent = volumeText;
      pin.textContent = next.pin ? `${next.joinAddress} · ${next.pin}` : "";
      cardCode.textContent = "";
      if (next.code) cardCode.appendChild(next.code);
      list(cardNext, next.queue.slice(0, 3));
      list(nextList, next.queue.slice(0, 3));
      draw();
    },
  };
}
