import { describe, expect, test } from "vitest";
import { readImport, splitCsv } from "./csv";

const read = (...lines: string[]) =>
  readImport(
    lines.join("\n"),
    ["folk", "opm-pop"],
    (link) => /^https:\/\/youtu\.be\/(\w{11})$/.exec(link)?.[1] ?? null,
  );
const header = "title,artist,language,genre,year,explicit,youtube";

describe("CSV as spreadsheets write it", () => {
  test("quotes, commas, line breaks and empty lines", () => {
    expect(
      splitCsv(
        '\uFEFFa,b\r\n"One, two","He said ""hi"""\r\n\r\n"two\nlines",x\r\n',
      ),
    ).toEqual([
      { line: 1, cells: ["a", "b"] },
      { line: 2, cells: ["One, two", 'He said "hi"'] },
      { line: 4, cells: ["two\nlines", "x"] },
    ]);
  });
  test("semicolons", () => {
    expect(splitCsv("a;b\n1,5;2")[1]!.cells).toEqual(["1,5", "2"]);
  });
});

test("reads good rows, with columns in any order", () => {
  expect(
    read(
      "Artist,Title,LANGUAGE,youtube,year,explicit,genre",
      "Koro,Niño,FIL,https://youtu.be/aaaaaaaaaaa,1998,Yes,Folk",
      "Koro,Ulan,en,,,,",
    ),
  ).toEqual({
    errors: [],
    rows: [
      {
        row: 2,
        title: "Niño",
        artist: "Koro",
        language: "fil",
        genre: "folk",
        year: 1998,
        explicit: true,
        videoId: "aaaaaaaaaaa",
      },
      {
        row: 3,
        title: "Ulan",
        artist: "Koro",
        language: "en",
        genre: null,
        year: null,
        explicit: false,
        videoId: null,
      },
    ],
  });
});

test("reports every mistake in every row", () => {
  const { rows, errors } = read(
    header,
    ",Koro,filipino,jazz,soon,maybe,https://example.com",
    "Ulan,Koro,fil,,,,",
    "ULAN,koro,fil,,,,",
    "Isa,Koro,fil,,,,,extra",
  );
  expect(rows.map(({ title }) => title)).toEqual(["Ulan"]);
  expect(errors.map(({ row, message }) => `${row}: ${message}`)).toEqual([
    '2: The genre "jazz" is not known.',
    "2: Explicit must be yes or no.",
    "2: The YouTube link does not lead to a video.",
    "2: The title is missing or longer than 200 characters.",
    "2: The language must be a code such as fil, ceb or en.",
    "2: The year must be a whole number, such as 1998.",
    "4: This is the same song as in row 3.",
    "5: There are more cells than columns. Is a quotation mark missing?",
  ]);
});

test.each([
  ["", "The file is empty."],
  [header, "There are no songs."],
  ["title,language\nx,fil", 'The column "artist" is missing.'],
  [
    "title,artist,language,singer\nx,x,fil,x",
    'The column "singer" is not known.',
  ],
  [
    "title,title,artist,language\nx,x,x,fil",
    'The column "title" appears twice.',
  ],
])("%j is refused as a whole", (text, message) => {
  expect(read(text).errors).toContainEqual({ row: 1, message });
});

test("500 rows with an error each give 500 errors", () => {
  const lines = Array.from({ length: 500 }, (_, n) => `Song ${n},Koro,,,,,`);
  expect(read(header, ...lines).errors).toHaveLength(500);
});
