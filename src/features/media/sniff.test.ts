// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { isReally, sniffLength } from "./domain/sniff";

const sample = (name: string) =>
  readFileSync(`supabase/sample-media/samples/${name}`).subarray(
    0,
    sniffLength,
  );
const types = {
  "a.webm": "video/webm",
  "c.mp4": "video/mp4",
  "d.mp3": "audio/mpeg",
  "e.weba": "audio/webm",
  "d.jpg": "image/jpeg",
};

test.each(Object.entries(types))("%s is really %s", (name, type) => {
  expect(isReally(type, sample(name))).toBe(true);
  for (const other of Object.values(types)) {
    // WebM with and without a picture cannot be told apart by its beginning.
    if (other.split("/")[1] === type.split("/")[1]) continue;
    expect(isReally(other, sample(name)), other).toBe(false);
  }
});

test.each(["video/mp4", "audio/mpeg", "image/png", "image/webp", "text/html"])(
  "a web page is never %s",
  (type) => {
    const page = new TextEncoder().encode("<html><script>alert(1)</script>");
    expect(isReally(type, page)).toBe(false);
    expect(isReally(type, new Uint8Array())).toBe(false);
  },
);
