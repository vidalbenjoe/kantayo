/** How lyrics look on this TV, and how late its speakers are. Kept on the TV. */
export const sizes = {
  medium: { label: "Medium", px: 72 },
  large: { label: "Large", px: 88 },
  extra: { label: "Extra large", px: 112 },
};

/** Each can be told from the cream words before it. lyrics-settings.test.ts checks. */
export const colours = {
  gumamela: { label: "Pink", hex: "#ff6070" },
  dagat: { label: "Blue", hex: "#5c93ff" },
  dahon: { label: "Green", hex: "#2aa957" },
  ube: { label: "Purple", hex: "#b975ff" },
};

export const limits = {
  dimPercent: { min: 20, max: 80, step: 10 },
  /** Positive shows the lyrics earlier. */
  offsetMs: { min: -1000, max: 1000, step: 50 },
};

export type LyricsSettings = {
  size: keyof typeof sizes;
  colour: keyof typeof colours;
  dimPercent: number;
  offsetMs: number;
};

const place = "kantayo.tv.lyrics";
const standard: LyricsSettings = {
  size: "large",
  colour: "gumamela",
  dimPercent: 40,
  offsetMs: 0,
};
const listeners = new Set<() => void>();
let settings = load();

function load(): LyricsSettings {
  let saved: Partial<LyricsSettings> = {};
  try {
    saved = (JSON.parse(localStorage.getItem(place) ?? "{}") ?? {}) as object;
  } catch {
    // Unreadable settings are no reason not to sing.
  }
  const { size, colour, dimPercent, offsetMs } = saved;
  return {
    size: isOneOf(sizes, size) ? size : standard.size,
    colour: isOneOf(colours, colour) ? colour : standard.colour,
    dimPercent: within("dimPercent", dimPercent),
    offsetMs: within("offsetMs", offsetMs),
  };
}

function within(name: keyof typeof limits, value: unknown) {
  const { min, max } = limits[name];
  return typeof value === "number" && value >= min && value <= max
    ? value
    : standard[name];
}

export const getLyricsSettings = () => settings;

function change(part: Partial<LyricsSettings>) {
  settings = { ...settings, ...part };
  localStorage.setItem(place, JSON.stringify(settings));
  listeners.forEach((listener) => listener());
}

/** Moves a number one step up or down, as far as it goes. */
export function step(name: keyof typeof limits, direction: 1 | -1) {
  const { min, max, step: size } = limits[name];
  const next = settings[name] + direction * size;
  change({ [name]: Math.max(min, Math.min(max, next)) });
}

/** Goes to the next choice, and from the last one back to the first. */
export function next(name: "size" | "colour") {
  const all = Object.keys(name === "size" ? sizes : colours);
  const at = all.indexOf(settings[name]);
  change({ [name]: all[(at + 1) % all.length] });
}

export function onLyricsSettings(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function isOneOf<T extends object>(
  choices: T,
  value: unknown,
): value is keyof T {
  return typeof value === "string" && Object.keys(choices).includes(value);
}
