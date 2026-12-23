// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8");

function token(name: string) {
  const hex = new RegExp(`--color-${name}: (#[0-9a-f]{6});`).exec(css)?.[1];
  if (!hex) throw new Error(`No token named ${name}`);
  return hex;
}

function luminance(hex: string) {
  const channel = (at: number) => {
    const v = parseInt(hex.slice(at, at + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string) {
  const x = luminance(token(a));
  const y = luminance(token(b));
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const surfaces = ["gabi", "gabi-surface", "gabi-raised"];

test.each(
  ["kapis", "ulap", "mangga", "gumamela", "dagat"].flatMap((text) =>
    surfaces.map((surface) => [text, surface] as const),
  ),
)("%s text is readable on %s", (text, surface) => {
  expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
});

test.each(["mangga", "mangga-hover", "gumamela", "gumamela-hover"])(
  "gabi text is readable on a %s button",
  (button) => {
    expect(contrast("gabi", button)).toBeGreaterThanOrEqual(4.5);
  },
);

test.each(surfaces)("control borders are visible on %s", (surface) => {
  expect(contrast("line", surface)).toBeGreaterThanOrEqual(3);
});

test("tokens avoid colour functions that older TVs lack", () => {
  expect(css.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(
    /oklch|oklab|color-mix/,
  );
});
