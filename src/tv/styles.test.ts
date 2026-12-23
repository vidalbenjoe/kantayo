// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const css = readFileSync("src/tv/styles.css", "utf8").replace(
  /\/\*[\s\S]*?\*\//g,
  "",
);

// Each of these arrived after Chromium 63 and would silently break old TVs.
test.each([
  ["gap", /(^|[\s;{])(row-|column-)?gap\s*:/],
  ["inset", /(^|[\s;{])inset\s*:/],
  ["min(), max() and clamp()", /\b(min|max|clamp)\(/],
  ["aspect-ratio", /aspect-ratio/],
  ["newer selectors", /:(focus-visible|is|where|has|not\([^)]*,)/],
  ["newer units", /\d(dvh|svh|lvh|cqw|cqh)\b/],
  ["newer colours", /oklch|oklab|color-mix|rgb\([^,)]*\s[^,)]*\)/],
  ["nesting and layers", /@layer|@container|&/],
])("TV styles avoid %s", (_, pattern) => {
  expect(css).not.toMatch(pattern);
});
