import { z } from "zod";
import type { PlaybackState, QueueItem } from "./queue";

// Names: letters from any script, but nothing invisible or line-breaking.
const cleanText = (max: number) =>
  z
    .string()
    .transform((text) => text.normalize("NFC").replace(/\s+/g, " ").trim())
    .refine((text) => text.length > 0 && [...text].length <= max)
    .refine((text) => !/[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/u.test(text));

const command = { commandId: z.uuid() };
const displayName = cleanText(24);
const token = z.string().regex(/^[A-Za-z0-9_-]{40,80}$/);

export const createSessionInput = z.strictObject({
  ...command,
  name: cleanText(60),
});

export const joinSessionInput = z.union([
  z.strictObject({
    ...command,
    displayName,
    pin: z.string().regex(/^\d{6}$/),
  }),
  z.strictObject({ ...command, displayName, token }),
]);

export const claimHostInput = z.strictObject({
  ...command,
  displayName,
  token,
});

export const updateSessionInput = z
  .strictObject({
    ...command,
    name: cleanText(60).optional(),
    joiningLocked: z.boolean().optional(),
    reservationsLocked: z.boolean().optional(),
    maxActivePerGuest: z.int().min(1).max(20).optional(),
    allowDuplicateSongs: z.boolean().optional(),
  })
  .refine((input) =>
    Object.entries(input).some(
      ([name, value]) => name !== "commandId" && value !== undefined,
    ),
  );

export const renameInput = z.strictObject({ ...command, displayName });
export const commandInput = z.strictObject(command);

export type JoinSessionInput = z.input<typeof joinSessionInput>;
export type ClaimHostInput = z.input<typeof claimHostInput>;
export type UpdateSessionInput = z.input<typeof updateSessionInput>;

export type Role = "display" | "host" | "guest";
export type RoomMember = {
  memberId: string;
  role: Role;
  displayName: string;
  online: boolean;
};
export type SessionRules = {
  joiningLocked: boolean;
  reservationsLocked: boolean;
  maxActivePerGuest: number;
  allowDuplicateSongs: boolean;
};
export type SessionSnapshot = {
  session: {
    id: string;
    name: string;
    /** Changes with the PIN and room code, which are fetched separately. */
    codeVersion: number;
    rules: SessionRules;
  };
  me: { memberId: string; role: Role; displayName: string };
  members: RoomMember[];
  /** Songs that wait, first one first. */
  queue: QueueItem[];
  playback: PlaybackState;
  /** The live channel. It changes when someone is removed. */
  channelTopic: string;
};
/** What the TV or a host shows so that others can join. */
export type RoomCode = { pin: string; roomToken: string };
/** The one-time code that makes someone the host. TV only. */
export type HostCode = { hostToken: string; hostExpiresAt: string };
export type CreatedSession = { sessionId: string } & RoomCode & HostCode;
export type JoinedSession = { sessionId: string };

export type ApiSuccess<T> = { data: T; revision: number; serverTime: string };
export type ApiFailure = {
  error: {
    code: string;
    message: string;
    details: { retryAfter?: number; limit?: number };
    requestId: string;
  };
};
