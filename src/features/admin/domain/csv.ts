import { adminSongInput, type ImportRow } from "@/shared/contracts/admin";

export const importColumns = [
  "title",
  "artist",
  "language",
  "genre",
  "year",
  "explicit",
  "youtube",
] as const;
type Column = (typeof importColumns)[number];
const required: Column[] = ["title", "artist", "language"];
export const maxImportRows = 1000;

type RowError = { row: number; message: string };

/**
 * Splits CSV as spreadsheets write it: quotes, commas and line breaks inside
 * quotes, and semicolons where a computer uses commas for decimals.
 */
export function splitCsv(text: string): { line: number; cells: string[] }[] {
  const source = text.replace(/^\uFEFF/, "");
  const header = source.slice(0, (source + "\n").search(/[\r\n]/));
  const separator =
    header.split(";").length > header.split(",").length ? ";" : ",";
  const rows: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let start = 1;

  const endRow = () => {
    cells.push(cell);
    if (cells.some((one) => one.trim())) rows.push({ line: start, cells });
    cells = [];
    cell = "";
  };
  for (let at = 0; at < source.length; at++) {
    const letter = source[at]!;
    if (letter === "\n") line++;
    if (quoted) {
      if (letter !== '"') cell += letter;
      else if (source[at + 1] === '"') {
        cell += letter;
        at++;
      } else quoted = false;
    } else if (letter === '"' && !cell.trim()) {
      cell = "";
      quoted = true;
    } else if (letter === separator) {
      cells.push(cell);
      cell = "";
    } else if (letter === "\n") {
      endRow();
      start = line;
    } else if (letter !== "\r") cell += letter;
  }
  endRow();
  return rows;
}

const yes = /^(yes|y|true|1|oo)$/i;
const no = /^(no|n|false|0|hindi|)$/i;

/** Checks every row before anything is saved, and reports every mistake. */
export function readImport(
  text: string,
  genres: string[],
  videoIdIn: (link: string) => string | null,
): { rows: ImportRow[]; errors: RowError[] } {
  const [header, ...lines] = splitCsv(text);
  const errors: RowError[] = [];
  if (!header) {
    return { rows: [], errors: [{ row: 1, message: "The file is empty." }] };
  }
  const names = header.cells.map((name) => name.trim().toLowerCase());
  for (const column of required) {
    if (!names.includes(column)) {
      errors.push({ row: 1, message: `The column "${column}" is missing.` });
    }
  }
  for (const [at, name] of names.entries()) {
    if (name && !importColumns.includes(name as Column)) {
      errors.push({ row: 1, message: `The column "${name}" is not known.` });
    }
    if (name && names.indexOf(name) !== at) {
      errors.push({ row: 1, message: `The column "${name}" appears twice.` });
    }
  }
  if (lines.length > maxImportRows) {
    errors.push({
      row: 1,
      message: `At most ${maxImportRows} songs fit in one file.`,
    });
  }
  if (errors.length) return { rows: [], errors };

  const seen = new Map<string, number>();
  const rows: ImportRow[] = [];
  for (const { line: row, cells } of lines) {
    const say = (message: string) => errors.push({ row, message });
    const value = (column: Column) => {
      const at = names.indexOf(column);
      return at < 0 ? "" : (cells[at] ?? "").trim();
    };
    const before = errors.length;
    if (
      cells.length > names.length &&
      cells.slice(names.length).some(Boolean)
    ) {
      say("There are more cells than columns. Is a quotation mark missing?");
    }
    const genre = value("genre").toLowerCase() || null;
    if (genre && !genres.includes(genre)) {
      say(`The genre "${genre}" is not known.`);
    }
    if (!yes.test(value("explicit")) && !no.test(value("explicit"))) {
      say("Explicit must be yes or no.");
    }
    const link = value("youtube");
    const videoId = link ? videoIdIn(link) : null;
    if (link && !videoId) say("The YouTube link does not lead to a video.");

    const { data, error } = adminSongInput.safeParse({
      title: value("title"),
      artist: value("artist"),
      language: value("language").toLowerCase(),
      genre: null,
      year: value("year") ? Number(value("year")) : null,
      explicit: yes.test(value("explicit")),
    });
    for (const column of new Set(error?.issues.map(({ path }) => path[0]))) {
      say(messages[column as string] ?? "Something in this row is not right.");
    }
    if (!data) continue;

    const same = [
      `${data.title} | ${data.artist}`.toLowerCase(),
      ...(videoId ? [`youtube ${videoId}`] : []),
    ];
    const first = same.map((key) => seen.get(key)).find(Boolean);
    if (first) say(`This is the same song as in row ${first}.`);
    for (const key of same) if (!seen.has(key)) seen.set(key, row);
    if (errors.length === before) rows.push({ ...data, genre, videoId, row });
  }
  if (!lines.length) errors.push({ row: 1, message: "There are no songs." });
  return { rows, errors };
}

const messages: Record<string, string> = {
  title: "The title is missing or longer than 200 characters.",
  artist: "The artist is missing or longer than 200 characters.",
  language: "The language must be a code such as fil, ceb or en.",
  year: "The year must be a whole number, such as 1998.",
};
