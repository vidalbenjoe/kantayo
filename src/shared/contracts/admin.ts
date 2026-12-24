import { z } from "zod";

const text = (longest: number) => z.string().trim().min(1).max(longest);
const day = z.iso.date();

export type AdminMe = {
  role: "admin" | "editor";
  genres: { slug: string; name: string }[];
};

// ----------------------------------------------------------------------- songs

export const songStatuses = [
  "draft",
  "published",
  "archived",
  /** Found by a guest on YouTube, and not in the songbook. */
  "linked",
] as const;
export type SongStatus = (typeof songStatuses)[number];

export const adminSongInput = z.strictObject({
  title: text(200),
  artist: text(200),
  language: z.string().regex(/^[a-z]{2,3}$/),
  genre: z
    .string()
    .regex(/^[a-z0-9-]{1,40}$/)
    .nullable(),
  year: z.int().min(1500).max(2200).nullable(),
  explicit: z.boolean(),
});
export type AdminSongInput = z.output<typeof adminSongInput>;

export const adminSongsQuery = z.strictObject({
  q: z.string().max(100).optional(),
  status: z.enum(songStatuses).optional(),
  cursor: z.string().max(1000).optional(),
});

export type AdminSong = AdminSongInput & {
  id: string;
  number: number;
  status: SongStatus;
  canPublish: boolean;
};
export type AdminSongPage = { songs: AdminSong[]; nextCursor: string | null };

export type AdminLyrics = {
  id: string;
  version: number;
  granularity: "line" | "word" | "syllable";
  lines: number;
  offsetMs: number;
  isActive: boolean;
};
export type AdminSource = {
  id: string;
  provider: "storage" | "youtube";
  mode: "embedded_lyrics_video" | "native";
  videoId: string | null;
  durationMs: number | null;
  status: "draft" | "ready" | "disabled" | "broken";
  rightsId: string;
  rightsCurrent: boolean;
  assets: { kind: AssetKind; mimeType: string; bytes: number }[];
  lyrics: AdminLyrics[];
};
export type AdminSongDetail = AdminSong & {
  sources: AdminSource[];
  history: { action: string; at: string }[];
};

// ---------------------------------------------------------------------- rights

export const rightsBases = [
  "owned",
  "commissioned",
  "licensed",
  "public_domain",
  "platform_embed",
] as const;

export const rightsInput = z
  .strictObject({
    licensor: text(200),
    basis: z.enum(rightsBases),
    /** Where the proof is: a contract number, a link, a folder. */
    reference: text(500),
    territories: z.array(text(60)).max(60),
    covers: z.array(text(60)).max(20),
    validFrom: day,
    validUntil: day.nullable(),
    notes: z.string().trim().max(2000),
  })
  .refine((r) => !r.validUntil || r.validUntil >= r.validFrom, {
    path: ["validUntil"],
    message: "The end is before the start.",
  });
export type RightsInput = z.output<typeof rightsInput>;
export type Rights = RightsInput & {
  id: string;
  isCurrent: boolean;
  songs: number;
};

// --------------------------------------------------------------------- sources

export const addSourceInput = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("native"), rightsId: z.uuid() }),
  z.strictObject({
    mode: z.literal("embedded_lyrics_video"),
    rightsId: z.uuid(),
    /** For YouTube. Without it, a video file follows. */
    videoId: z
      .string()
      .regex(/^[A-Za-z0-9_-]{11}$/)
      .optional(),
  }),
]);
export const updateSourceInput = z.strictObject({
  rightsId: z.uuid().optional(),
  enabled: z.boolean().optional(),
});

/** What each kind of file may be. The first name is used for storing it. */
export const uploadTypes = {
  video: { "video/mp4": "mp4", "video/webm": "webm" },
  instrumental: { "audio/mpeg": "mp3", "audio/webm": "weba" },
  background_image: {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  },
  background_video: { "video/mp4": "mp4", "video/webm": "webm" },
} as const satisfies Record<string, Record<string, string>>;
export type AssetKind = keyof typeof uploadTypes;
export const maxUploadBytes = 50 * 1024 * 1024;

export const beginUploadInput = z
  .strictObject({
    sourceId: z.uuid(),
    kind: z.enum(Object.keys(uploadTypes) as [AssetKind, ...AssetKind[]]),
    mimeType: z.string().max(100),
    bytes: z.int().min(1).max(maxUploadBytes),
  })
  .refine(({ kind, mimeType }) => Object.hasOwn(uploadTypes[kind], mimeType), {
    path: ["mimeType"],
    message: "This kind of file does not fit here.",
  });
export type BeginUpload = { uploadId: string; url: string };
export const finishUploadInput = z.strictObject({
  /** Read by the browser. Not needed for pictures. */
  durationMs: z.int().min(1000).max(3_600_000).nullable(),
});

// ---------------------------------------------------------------------- lyrics

export const lyricsUploadInput = z.strictObject({
  format: z.enum(["lrc", "json"]),
  text: z.string().min(1).max(1_000_000),
});
export type LyricsUpload = {
  /** Null when nothing in the file could be used, so nothing was saved. */
  song: AdminSongDetail | null;
  problems: { line: number; message: string }[];
  suggestions: { title?: string; artist?: string; language?: string };
};
export const updateLyricsInput = z.strictObject({
  activate: z.boolean().optional(),
  offsetMs: z.int().min(-10_000).max(10_000).optional(),
});

// --------------------------------------------------------------------- imports

export const playlistInput = z.strictObject({
  playlistId: z.string().regex(/^[A-Za-z0-9_-]{10,64}$/),
});
export type Playlist = {
  videos: { videoId: string; title: string; channel: string }[];
  /** Deleted, private, or not allowed to play in other apps. */
  unplayable: number;
  /** The playlist is longer than what was read. */
  isCut: boolean;
};
export const importInput = z.strictObject({ csv: z.string().max(1_000_000) });
export type ImportRow = AdminSongInput & {
  row: number;
  videoId: string | null;
};
export type ImportCheck = {
  /** Null when there are errors, so there is nothing to confirm. */
  importId: string | null;
  total: number;
  /** Rows whose songs are here already. They are skipped. */
  existing: number[];
  errors: { row: number; message: string }[];
};
export const commitImportInput = z.strictObject({ publish: z.boolean() });
export type ImportResult = { created: number; published: number };

// --------------------------------------------------------------------- reports

const longestReportDays = 366;
const reportDays = {
  from: day,
  /** The last day, which counts too. */
  to: day,
};
const isFair = ({ from, to }: { from: string; to: string }) => {
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
  return days >= 1 && days <= longestReportDays;
};
export const reportQuery = z.strictObject(reportDays).refine(isFair);
export const historyQuery = z
  .strictObject({ ...reportDays, cursor: z.string().max(1000).optional() })
  .refine(isFair);

export type Report = {
  rooms: number;
  totals: {
    started: number;
    completed: number;
    failed: number;
    playedMs: number;
  };
  /** Only days on which somebody sang. */
  days: { day: string; started: number }[];
  songs: {
    id: string;
    title: string;
    artist: string;
    started: number;
    completed: number;
    failed: number;
  }[];
};
export type HistoryPage = {
  songs: {
    id: string;
    title: string;
    artist: string;
    at: string;
    status: "completed" | "skipped" | "failed" | "ended";
    playedMs: number | null;
  }[];
  nextCursor: string | null;
};
export type UsageRow = {
  number: number;
  title: string;
  artist: string;
  provider: string | null;
  videoId: string | null;
  licensor: string | null;
  reference: string | null;
  started: number;
  completed: number;
  failed: number;
  playedMs: number;
};

// --------------------------------------------------------- open rooms, settings

export type OpenRoom = {
  id: string;
  createdAt: string;
  lastActivityAt: string;
  people: number;
  waiting: number;
  playing: string | null;
  tvOnline: boolean;
};
export type OpenRooms = { total: number; rooms: OpenRoom[] };

export const settingsInput = z
  .strictObject({
    youtubeEnabled: z.boolean(),
    newRoomsAllowed: z.boolean(),
    songsPerGuest: z.int().min(1).max(20),
    allowDuplicateSongs: z.boolean(),
  })
  .partial();
export type Settings = Required<z.output<typeof settingsInput>> & {
  youtubeSearchesToday: number;
  lastCleanUp: {
    at: string;
    members: number;
    singerNames: number;
    anonymousUsers: number;
    youtubeSongs: number;
  } | null;
};
