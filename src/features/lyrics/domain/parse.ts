import {
  lyricsDocument,
  maxLineLength,
  maxLines,
  type LyricLine,
  type LyricSegment,
  type LyricsDocument,
} from "@/shared/contracts/lyrics";
import { checkTimes, type LyricsProblem } from "./rules";

export type LyricsFormat = "lrc" | "json";
export type ParsedLyrics = {
  /** Null when nothing in the file can be used. */
  document: LyricsDocument | null;
  problems: LyricsProblem[];
  /** What the file says about itself, for a person to accept or ignore. */
  suggestions: { title?: string; artist?: string; language?: string };
};

/** A line without an end stays until the next one, but not for ever. */
const longestLineMs = 8000;
/** The last word of a line when the file does not say how long it is held. */
const lastWordMs = 1000;

export function parseLyrics(
  format: LyricsFormat,
  file: string,
  durationMs: number,
): ParsedLyrics {
  const text = file.replace(/^\uFEFF/, "");
  return format === "json"
    ? parseJson(text, durationMs)
    : parseLrc(text, durationMs);
}

function parseJson(text: string, durationMs: number): ParsedLyrics {
  const refuse = (problems: LyricsProblem[]) => ({
    document: null,
    problems,
    suggestions: {},
  });
  let content: unknown;
  try {
    content = JSON.parse(text);
  } catch {
    return refuse([{ line: 1, message: "This is not a valid JSON file." }]);
  }
  const { data, error } = lyricsDocument.safeParse(content);
  if (error) {
    return refuse(
      error.issues.map(({ path, message }) => ({
        // Names the lyric line where there is one: ["lines", 3, "text"].
        line: typeof path[1] === "number" ? path[1] + 1 : 1,
        message: `${path.join(".") || "file"}: ${message}`,
      })),
    );
  }
  // JSON states every time itself, so nothing is guessed or repaired.
  const problems = checkTimes(data, durationMs);
  return problems.length
    ? refuse(problems)
    : { document: data, problems, suggestions: {} };
}

const time = String.raw`(\d{1,3}):([0-5]?\d)(?:[.:](\d{1,3}))?`;
const lineTime = new RegExp(String.raw`^\s*\[${time}\]`);
const wordTimes = new RegExp(`<${time}>`, "g");
const tag = /^\s*\[([a-z#]+):(.*)\]\s*$/i;

function toMs(minutes: string, seconds: string, fraction = "") {
  const rest = Number(fraction.padEnd(3, "0"));
  return Number(minutes) * 60_000 + Number(seconds) * 1000 + rest;
}

type Word = { startMs: number; text: string };
/** One line at one time. An empty text only ends the line before it. */
type Entry = {
  source: number;
  startMs: number;
  text: string;
  words: Word[];
  /** From a marker after the last word. */
  endMs?: number;
};

/** LRC, with or without the word times of Enhanced LRC. */
function parseLrc(file: string, durationMs: number): ParsedLyrics {
  const problems: LyricsProblem[] = [];
  const suggestions: ParsedLyrics["suggestions"] = {};
  const entries: Entry[] = [];
  let offsetMs = 0;

  file.split(/\r\n|\r|\n/).forEach((raw, index) => {
    const source = index + 1;
    const say = (message: string) => problems.push({ line: source, message });
    if (!raw.trim()) return;

    let rest = raw;
    const starts: number[] = [];
    for (let found; (found = lineTime.exec(rest));) {
      starts.push(toMs(found[1]!, found[2]!, found[3]));
      rest = rest.slice(found[0].length);
    }
    if (!starts.length) {
      const [, name, value] = tag.exec(raw) ?? [];
      const known = name?.toLowerCase();
      if (known === "offset") {
        const parsed = /^\s*([+-]?\d{1,6})\s*$/.exec(value!);
        if (parsed) offsetMs = Number(parsed[1]);
        else say("The offset is not a number of milliseconds.");
      } else if (known === "ti") suggestions.title = value!.trim();
      else if (known === "ar") suggestions.artist = value!.trim();
      else if (known === "la") suggestions.language = value!.trim();
      else if (!known) say("This line has no time, so it was left out.");
      return;
    }

    const { text, words, endMs } = readWords(rest, starts[0]!);
    if (text.length > maxLineLength) {
      return say(
        `Longer than ${maxLineLength} characters, so it was left out.`,
      );
    }
    for (const startMs of starts) {
      // A repeated line repeats its words at the same distance.
      const shift = startMs - starts[0]!;
      entries.push({
        source,
        startMs,
        text,
        words: words.map((word) => ({
          ...word,
          startMs: word.startMs + shift,
        })),
        ...(endMs === undefined ? {} : { endMs: endMs + shift }),
      });
    }
  });

  for (const entry of entries) {
    // By convention a positive offset shows lyrics earlier.
    entry.startMs = Math.max(0, entry.startMs - offsetMs);
    if (entry.endMs !== undefined) entry.endMs -= offsetMs;
    for (const word of entry.words) {
      word.startMs = Math.max(0, word.startMs - offsetMs);
    }
  }
  entries.sort((a, b) => a.startMs - b.startMs);

  const lines: LyricLine[] = [];
  let hasSyllables = false;
  entries.forEach((entry, index) => {
    if (!entry.text) return;
    const say = (message: string) =>
      problems.push({ line: entry.source, message });
    const before = lines[lines.length - 1];
    if (entry.startMs >= durationMs) {
      return say("This line starts after the song ends, so it was left out.");
    }
    if (before?.startMs === entry.startMs) {
      return say("Another line has the same time, so this one was left out.");
    }
    if (lines.length === maxLines) {
      return say(`Only ${maxLines} lines are allowed, so it was left out.`);
    }
    const next = entries
      .slice(index + 1)
      .find(({ startMs }) => startMs > entry.startMs);
    const latest = Math.min(next?.startMs ?? Infinity, durationMs);
    const line: LyricLine = {
      startMs: entry.startMs,
      endMs: Math.min(latest, entry.startMs + longestLineMs),
      text: entry.text,
    };
    if (entry.words.length) {
      const segments = toSegments(entry, latest);
      if (segments) {
        line.segments = segments;
        line.endMs = segments[segments.length - 1]!.endMs;
        hasSyllables =
          hasSyllables ||
          segments.slice(0, -1).some(({ text }) => !text.endsWith(" "));
      } else {
        say("The word times are out of order, so the whole line is coloured.");
      }
    }
    lines.push(line);
  });

  problems.sort((a, b) => a.line - b.line);
  if (!lines.length) {
    problems.push({ line: 1, message: "No line in this file can be used." });
    return { document: null, problems, suggestions };
  }
  const document: LyricsDocument = {
    version: 1,
    granularity: hasSyllables
      ? "syllable"
      : lines.some(({ segments }) => segments)
        ? "word"
        : "line",
    lines,
  };
  return { document, problems, suggestions };
}

const tidy = (text: string) => text.replace(/\s+/g, " ");

/** Splits "Isa <00:10.50>dalawa <00:11.00>" into words with their times. */
function readWords(rest: string, lineStart: number) {
  // The pattern has three groups, so the parts come in fours.
  const parts = rest.split(wordTimes);
  if (parts.length === 1) return { text: tidy(rest).trim(), words: [] };

  const words: Word[] = [];
  let endMs: number | undefined;
  for (let at = 0; at < parts.length; at += 4) {
    const startMs = at
      ? toMs(parts[at - 3]!, parts[at - 2]!, parts[at - 1])
      : lineStart;
    let text = tidy(parts[at]!);
    // Some files put the space after the marker. It belongs to the word before.
    const previous = words[words.length - 1];
    if (text.startsWith(" ")) {
      text = text.slice(1);
      if (previous && !previous.text.endsWith(" ")) previous.text += " ";
    }
    if (text) {
      words.push({ startMs, text });
    } else if (at && words.length) {
      // A marker without a word: the word before it ends here.
      if (parts.slice(at + 4).some(isWord)) words.push({ startMs, text: "" });
      else endMs ??= startMs;
    }
  }
  const last = words[words.length - 1];
  if (last) last.text = last.text.replace(/ $/, "");
  return { text: words.map(({ text }) => text).join(""), words, endMs };
}
const isWord = (part: string | undefined, index: number) =>
  index % 4 === 0 && Boolean(part?.trim());

/** Null when the times make no sense. The words are then not coloured singly. */
function toSegments(entry: Entry, latest: number): LyricSegment[] | null {
  const segments: LyricSegment[] = [];
  let from = entry.startMs;
  for (const [index, { startMs, text }] of entry.words.entries()) {
    const next = entry.words[index + 1]?.startMs;
    const endMs = next ?? Math.min(entry.endMs ?? startMs + lastWordMs, latest);
    if (startMs < from || endMs <= startMs || endMs > latest) return null;
    from = endMs;
    // An empty word is a rest between two words.
    if (text) segments.push({ startMs, endMs, text });
  }
  return segments;
}
