import { button, h } from "./dom";
import {
  colours,
  getLyricsSettings,
  next,
  onLyricsSettings,
  sizes,
  step,
} from "./lyrics-settings";
import { createLyricsView } from "./lyrics-view";

/** Shown when no song with our own lyrics plays. The words are our tagline. */
const example = {
  lines: [
    {
      startMs: 0,
      endMs: 2000,
      text: "Kanta tayo, kahit saan",
      segments: [
        { startMs: 0, endMs: 1000, text: "Kanta tayo, " },
        { startMs: 1000, endMs: 2000, text: "kahit saan" },
      ],
    },
    { startMs: 2000, endMs: 4000, text: "Ikaw na ang susunod!" },
  ],
};

/** "0.15 s later", from an offset in which positive is earlier. */
function timing(offsetMs: number) {
  if (offsetMs === 0) return "As in the song";
  const seconds = (Math.abs(offsetMs) / 1000).toFixed(2);
  return `${seconds} s ${offsetMs > 0 ? "earlier" : "later"}`;
}

/** Changes apply at once, to the lyrics of the song that is playing if any. */
export function createLyricsSettingsScreen(onDone: () => void) {
  const view = createLyricsView(example);
  const texts: (() => void)[] = [];

  const setting = (
    name: string,
    read: () => string,
    ...choices: [label: string, onPress: () => void][]
  ) => {
    const value = h("span", "value");
    texts.push(() => (value.textContent = `${name}: ${read()}`));
    return h(
      "div",
      "setting",
      value,
      ...choices.map(([label, onPress]) => button(label, onPress)),
    );
  };

  const show = () => {
    texts.forEach((write) => write());
    // Half of a word, to show how the colour moves.
    view.render(1400);
  };
  const forget = onLyricsSettings(show);

  const element = h(
    "main",
    "",
    h("div", "preview", view.element),
    h(
      "div",
      "settings",
      h("h1", "", "Lyrics settings"),
      setting("Size", () => sizes[getLyricsSettings().size].label, [
        "Change size",
        () => next("size"),
      ]),
      setting("Colour", () => colours[getLyricsSettings().colour].label, [
        "Change colour",
        () => next("colour"),
      ]),
      setting(
        "Background",
        () => `${getLyricsSettings().dimPercent}% darker`,
        ["Lighter", () => step("dimPercent", -1)],
        ["Darker", () => step("dimPercent", 1)],
      ),
      setting(
        "Timing",
        () => timing(getLyricsSettings().offsetMs),
        ["Earlier", () => step("offsetMs", 1)],
        ["Later", () => step("offsetMs", -1)],
      ),
      h(
        "p",
        "quiet",
        "If words change colour before you hear them, as with Bluetooth speakers, choose Later.",
      ),
      button("Done", onDone, "primary"),
    ),
  );
  return {
    element,
    /** Measuring needs the element to be on the page. */
    update: show,
    close() {
      forget();
      view.dispose();
    },
  };
}
