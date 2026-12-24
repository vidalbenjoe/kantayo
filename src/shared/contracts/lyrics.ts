import { z } from "zod";

/** Limits that keep one song's lyrics small enough for a TV. */
export const maxLines = 500;
export const maxLineLength = 200;

const ms = z.int().min(0).max(3_600_000);
const segment = z.strictObject({
  startMs: ms,
  endMs: ms,
  /** With its own trailing space, so that the segments join to the line. */
  text: z.string().min(1).max(maxLineLength),
});
const line = z.strictObject({
  startMs: ms,
  endMs: ms,
  text: z.string().min(1).max(maxLineLength),
  /** Word or syllable times. Without them, a line changes colour as a whole. */
  segments: z.array(segment).min(1).max(maxLineLength).optional(),
  /** Reserved for duets. */
  part: z.string().max(20).optional(),
});

/** The one format that Kantayo plays. Every lyrics file is turned into it. */
export const lyricsDocument = z.strictObject({
  version: z.literal(1),
  language: z.string().max(10).optional(),
  granularity: z.enum(["line", "word", "syllable"]),
  lines: z.array(line).min(1).max(maxLines),
});

export type LyricSegment = z.output<typeof segment>;
export type LyricLine = z.output<typeof line>;
export type LyricsDocument = z.output<typeof lyricsDocument>;
