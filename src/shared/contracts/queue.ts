import { z } from "zod";
import type { ReportedStatus } from "./player";

export type QueueItem = {
  id: string;
  memberId: string;
  singerName: string;
  song: { id: string; number: number; title: string; artist: string };
};

export type PlaybackState = {
  /** Names one performance. Advancing must say which one it means. */
  playbackId: string | null;
  item: QueueItem | null;
  durationMs: number | null;
  /** Several songs failed in a row, so the host must decide to go on. */
  stalled: boolean;
  /** The last song that could not be played, until things go well again. */
  problem: { title: string; reason: "unavailable" | "playback" } | null;

  // What the host wants
  desiredStatus: "playing" | "paused";
  /** A higher number tells the TV to jump to `seekToMs` once. */
  seekSeq: number;
  seekToMs: number;
  /** From 0 to 100. */
  volume: number;
  muted: boolean;

  // What the TV last said. Phones work out the present position from it.
  reportedStatus: ReportedStatus;
  positionMs: number;
  positionReportedAt: string;
  /** Rises when another screen becomes the player. */
  playerEpoch: number;
  playerOnline: boolean;
};

/**
 * Why the queue moves on. The TV reports the first three; the last two are
 * decisions of a host.
 */
export const advanceReasons = [
  "completed",
  "failed",
  "start",
  "skipped",
  "resume",
] as const;

const command = { commandId: z.uuid() };

export const reserveSongInput = z.strictObject({
  ...command,
  songId: z.uuid(),
});

export const moveItemInput = z.strictObject({
  ...command,
  /** The song to follow. Null puts it first. */
  afterItemId: z.uuid().nullable(),
});

export const advanceInput = z.strictObject({
  ...command,
  expectedPlaybackId: z.uuid().nullable(),
  reason: z.enum(advanceReasons),
  playedMs: z.int().min(0).max(86_400_000).optional(),
  /** The TV's own reasons need it. Hosts have none. */
  leaseId: z.uuid().optional(),
});

export type Reservation = { itemId: string; position: number };
export type AdvanceResult = { changed: boolean; playbackId: string | null };
