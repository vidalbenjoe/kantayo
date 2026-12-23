// @vitest-environment node
import { expect, test } from "vitest";
import { formatDuration, languageName } from "./describe";

test.each([
  [238_000, "3:58"],
  [180_000, "3:00"],
  [59_600, "1:00"],
  [65_400, "1:05"],
])("%i ms is %s", (ms, text) => expect(formatDuration(ms)).toBe(text));

test.each([
  ["fil", "Filipino"],
  ["ceb", "Cebuano"],
  ["en", "English"],
])("%s is %s", (code, name) => expect(languageName(code)).toBe(name));
