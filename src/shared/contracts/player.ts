import { z } from "zod";
import type { LyricsDocument } from "./lyrics";

/**
 * Something a screen can play. The kind decides which engine plays it, so a new
 * source needs a provider on the server and perhaps an engine, nothing else.
 */
export type PlayableDescriptor =
  | { kind: "file-video"; url: string; mimeType: string }
  | {
      /** Music without a picture. Only here does Kantayo draw lyrics itself. */
      kind: "native-audio";
      url: string;
      mimeType: string;
      lyrics: LyricsDocument;
      /** Corrects the whole file. Positive shows the lyrics earlier. */
      lyricsOffsetMs: number;
      /** Null means the TV's own scene. */
      background: { kind: "image" | "video"; url: string } | null;
    }
  | { kind: "youtube"; videoId: string };

/** What the TV can say about the current song. */
export const reportedStatuses = [
  "loading",
  "playing",
  "paused",
  "buffering",
  "blocked",
] as const;
export type ReportedStatus = (typeof reportedStatuses)[number];

const command = { commandId: z.uuid() };
const positionMs = z.int().min(0).max(86_400_000);

export const claimPlayerInput = z.strictObject({
  ...command,
  /** Made by one browser tab, and kept by it. */
  leaseId: z.uuid(),
  /** Take over from another screen that is still playing. */
  takeover: z.boolean(),
});

export const reportInput = z.strictObject({
  leaseId: z.uuid(),
  playbackId: z.uuid().nullable(),
  status: z.enum(reportedStatuses),
  positionMs,
});

const forPlayback = { ...command, playbackId: z.uuid() };
export const controlInput = z.discriminatedUnion("action", [
  z.strictObject({ ...forPlayback, action: z.literal("play") }),
  z.strictObject({ ...forPlayback, action: z.literal("pause") }),
  z.strictObject({ ...forPlayback, action: z.literal("restart") }),
  z.strictObject({ ...forPlayback, action: z.literal("seek"), positionMs }),
  z.strictObject({ ...command, action: z.literal("mute") }),
  z.strictObject({ ...command, action: z.literal("unmute") }),
  z.strictObject({
    ...command,
    action: z.literal("setVolume"),
    volume: z.int().min(0).max(100),
  }),
]);

export const playerMediaQuery = z.strictObject({
  leaseId: z.uuid(),
  playbackId: z.uuid(),
});

export type PlayerClaim = { granted: boolean; epoch: number };
