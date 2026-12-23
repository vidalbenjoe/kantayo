import { pickNext, type Direction } from "@/shared/lib/spatial-nav";

const arrows: Record<string, Direction> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};
// Samsung sends 10009 for Back, LG sends 461.
const backCodes = [10009, 461];

type MediaKey = "toggle" | "play" | "pause" | "next";
const mediaKeys: Record<string, MediaKey> = {
  MediaPlayPause: "toggle",
  MediaPlay: "play",
  MediaPause: "pause",
  MediaStop: "pause",
  MediaTrackNext: "next",
};
// The same keys on TVs whose browsers do not name them
const mediaCodes: Record<number, MediaKey> = {
  10252: "toggle",
  415: "play",
  19: "pause",
  413: "pause",
  10233: "next",
};

const buttons = () =>
  Array.from(document.querySelectorAll<HTMLButtonElement>("button")).filter(
    (button) => !button.disabled && button.getClientRects().length > 0,
  );

export function focusFirst() {
  buttons()[0]?.focus();
}

type RemoteActions = {
  onBack: () => void;
  onMediaKey: (key: MediaKey) => void;
  /** Any other use of the remote. True means that it has been dealt with. */
  onPress: () => boolean;
};

/** Arrow keys move between buttons. Pointer remotes simply click. */
export function listenToRemote({ onBack, onMediaKey, onPress }: RemoteActions) {
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" || backCodes.includes(event.keyCode)) {
      event.preventDefault();
      onBack();
      return;
    }
    const media = mediaKeys[event.key] ?? mediaCodes[event.keyCode];
    if (media) {
      event.preventDefault();
      onMediaKey(media);
      return;
    }
    const direction = arrows[event.key];
    if (!direction && event.key !== "Enter" && event.key !== " ") return;
    if (onPress()) {
      event.preventDefault();
      return;
    }
    if (!direction) return;
    event.preventDefault();

    const all = buttons();
    const current = all.find((item) => item === document.activeElement);
    if (!current) return focusFirst();
    const others = all.filter((item) => item !== current);
    const next = pickNext(
      current.getBoundingClientRect(),
      others.map((item) => item.getBoundingClientRect()),
      direction,
    );
    others[next]?.focus();
  });

  // Pointer remotes tremble a little even when nobody means to use them.
  let from = { x: 0, y: 0 };
  document.addEventListener("mousemove", ({ clientX: x, clientY: y }) => {
    if (Math.abs(x - from.x) + Math.abs(y - from.y) < 24) return;
    from = { x, y };
    onPress();
  });
  document.addEventListener("click", () => void onPress());
}
