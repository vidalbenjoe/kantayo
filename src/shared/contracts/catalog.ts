import { z } from "zod";

export type Song = {
  id: string;
  /** What singers know by heart and type in. Never changes. */
  number: number;
  title: string;
  artist: string;
  /** An ISO 639 code, such as "fil". */
  language: string;
  genre: string | null;
  year: number | null;
  explicit: boolean;
  /** Unknown for YouTube videos until they play. */
  durationMs: number | null;
  isYouTube: boolean;
};
export type SongPage = { songs: Song[]; nextCursor: string | null };
/** Favourites, or what this person sang before. */
export type MySongs = { songs: Song[] };
export type CatalogFilters = {
  genres: { slug: string; name: string }[];
  languages: string[];
  /** Whether rooms can search YouTube, which needs a key from Google. */
  canSearchYouTube: boolean;
};

export const maxQueryLength = 100;

export const youtubeSearchInput = z.strictObject({
  q: z
    .string()
    .trim()
    .min(1)
    .max(maxQueryLength)
    .transform((text) => text.replaceAll("\0", " ")),
});

/** A song from a YouTube link that a guest has pasted. */
export const youtubeSongInput = z.strictObject({
  videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
});

/** The address of a song search. Unknown names are refused. */
export const songSearchInput = z.strictObject({
  q: z
    .string()
    .max(maxQueryLength)
    // The database cannot store this character, and nobody can type it.
    .transform((text) => text.replaceAll("\0", " "))
    .optional(),
  genre: z
    .string()
    .regex(/^[a-z0-9-]{1,40}$/)
    .optional(),
  language: z
    .string()
    .regex(/^[a-z]{2,3}$/)
    .optional(),
  cursor: z.string().max(1000).optional(),
});
