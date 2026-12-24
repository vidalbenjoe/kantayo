import { expect, test } from "vitest";
import { readImport } from "./csv";
import { csvCell, guessSong } from "./guess-song";

test.each([
  [
    "ULAN SA BUBONG - Koro Pansubok (HD Karaoke)",
    "ULAN SA BUBONG",
    "Koro Pansubok",
  ],
  ["Ulan – Koro [Karaoke Version] | Lower Key", "Ulan", "Koro"],
  ["Ulan (Karaoke) in the style of Koro", "Ulan", "Koro"],
  ["Ulan - As popularized by Koro (Videoke)", "Ulan", "Koro"],
  ["Ulan by Koro Karaoke", "Ulan", "Koro"],
  ["Ulan - Koro - Karaoke with lyrics", "Ulan", "Koro"],
  ["Ulan (Taglish) - Koro", "Ulan (Taglish)", "Koro"],
  ['"Ulan" Karaoke', "Ulan", ""],
  ["Karaoke", "Karaoke", ""],
  ["(Karaoke)", "(Karaoke)", ""],
])("%s", (name, title, artist) => {
  expect(guessSong(name)).toEqual({ title, artist });
});

test("any name survives the way through CSV", () => {
  const name = 'He said "hi", twice;\nand\tleft';
  const { rows, errors } = readImport(
    `title,artist,language\n${csvCell(name)},x,fil`,
    [],
    () => null,
  );
  expect(errors).toEqual([]);
  expect(rows[0]!.title).toBe('He said "hi", twice; and left');
});
