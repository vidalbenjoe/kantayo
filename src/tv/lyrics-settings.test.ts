import { beforeEach, describe, expect, test, vi } from "vitest";
import { colours } from "./lyrics-settings";

const place = "kantayo.tv.lyrics";
const start = async (saved?: string) => {
  vi.resetModules();
  localStorage.clear();
  if (saved !== undefined) localStorage.setItem(place, saved);
  return import("./lyrics-settings");
};
const standard = {
  size: "large",
  colour: "gumamela",
  dimPercent: 40,
  offsetMs: 0,
};

/** Contrast as WCAG 2 defines it. */
function contrast(one: string, other: string) {
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((at) => {
      const value = parseInt(hex.slice(at, at + 2), 16) / 255;
      return value <= 0.04045
        ? value / 12.92
        : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const [low, high] = [light(one), light(other)].sort((a, b) => a - b);
  return (high! + 0.05) / (low! + 0.05);
}

test.each(Object.values(colours))(
  "$label can be read and told apart",
  ({ hex }) => {
    expect(contrast(hex, "#0b1220")).toBeGreaterThan(4.5);
    // Not less than the approved pink on cream, which also has a moving marker.
    expect(contrast(hex, "#f6efe0")).toBeGreaterThanOrEqual(2.5);
  },
);

describe("settings of this TV", () => {
  beforeEach(() => localStorage.clear());

  test.each([
    undefined,
    "",
    "null",
    "not json",
    '{"size":"huge","colour":"toString","dimPercent":95,"offsetMs":"50"}',
    '{"offsetMs":-1050}',
  ])("%j gives the standard settings", async (saved) => {
    expect((await start(saved)).getLyricsSettings()).toEqual(standard);
  });

  test("are kept, and tell the lyrics about every change", async () => {
    const { step, next, onLyricsSettings } = await start();
    const heard = vi.fn();
    const forget = onLyricsSettings(heard);
    next("size");
    next("colour");
    step("offsetMs", -1);
    step("dimPercent", 1);
    expect(heard).toHaveBeenCalledTimes(4);
    forget();
    const kept = localStorage.getItem(place)!;
    expect((await start(kept)).getLyricsSettings()).toEqual({
      size: "extra",
      colour: "dagat",
      dimPercent: 50,
      offsetMs: -50,
    });
  });

  test("stop at their limits, and choices go round", async () => {
    const { step, next, getLyricsSettings } = await start();
    for (let n = 0; n < 30; n++) {
      step("offsetMs", 1);
      step("dimPercent", -1);
    }
    for (let n = 0; n < 3; n++) next("size");
    expect(getLyricsSettings()).toEqual({
      ...standard,
      offsetMs: 1000,
      dimPercent: 20,
    });
  });
});
