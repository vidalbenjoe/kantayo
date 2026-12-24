/** Every error the API can return, with its status and a plain message. */
export const apiErrors = {
  INVALID_INPUT: [400, "Something in that request was not right."],
  NOT_AUTHENTICATED: [401, "This device is no longer signed in."],
  BAD_ORIGIN: [403, "This request came from another site."],
  NOT_A_MEMBER: [403, "You are not in this room."],
  REMOVED: [403, "The host removed you from this room."],
  HOST_ONLY: [403, "Only the host can do that."],
  DISPLAY_ONLY: [403, "Only the TV can do that."],
  LEASE_LOST: [403, "This session is playing on another screen."],
  MFA_REQUIRED: [403, "Please confirm with your authenticator app first."],
  ADMIN_ONLY: [403, "This account may not manage songs."],
  FULL_ADMIN_ONLY: [403, "Only a full admin can do that. You are an editor."],
  NOT_FOUND: [404, "That is no longer here."],
  INVALID_CODE: [404, "That code does not work. Check the TV and try again."],
  RESERVATIONS_LOCKED: [409, "The host has paused reservations."],
  RESERVATION_LIMIT_REACHED: [
    409,
    "You have the most songs you can have waiting. Sing one first!",
  ],
  DUPLICATE_SONG: [409, "Someone already has this song in the queue."],
  SONG_UNAVAILABLE: [409, "This song is not available any more."],
  VIDEO_UNAVAILABLE: [
    409,
    "YouTube does not let this video play here. Try another one.",
  ],
  YOUTUBE_SEARCH_LIMIT: [
    429,
    "YouTube searches are used up for today. You can still paste a YouTube link.",
  ],
  YOUTUBE_OFF: [409, "YouTube songs are switched off for now."],
  SONG_NOT_READY: [
    409,
    "This song needs a complete source with current rights before it can be published.",
  ],
  VIDEO_EXISTS: [409, "Another song already uses this YouTube video."],
  PLAYLIST_NOT_FOUND: [
    404,
    "YouTube does not show this playlist. Make it public or unlisted, then try again.",
  ],
  YOUTUBE_KEY_MISSING: [
    409,
    "This needs a key from Google first. See YOUTUBE_API_KEY in the README.",
  ],
  WRONG_FILE: [409, "The file is not what its name says. Nothing was changed."],
  FAVORITES_FULL: [
    409,
    "You have saved as many songs as you can. Remove one first.",
  ],
  QUEUE_FULL: [409, "The queue is full."],
  ITEM_NOT_QUEUED: [409, "That song is no longer waiting."],
  NOTHING_PLAYING: [409, "Nothing is playing."],
  ALREADY_PLAYING: [409, "A song is already playing."],
  PLAYBACK_STALLED: [409, "Several songs failed. The host can try again."],
  ROOMS_PAUSED: [
    503,
    "New rooms are paused for a short while. Please try again later.",
  ],
  JOINING_LOCKED: [409, "The host has locked the room."],
  ROOM_FULL: [409, "This room is full."],
  SESSION_ENDED: [410, "This session has ended."],
  RATE_LIMITED: [429, "Too many tries. Please wait a little."],
  YOUTUBE_UNREACHABLE: [
    503,
    "YouTube did not answer. Please try again in a moment.",
  ],
  INTERNAL: [500, "Something went wrong on our side. Please try again."],
} as const satisfies Record<string, readonly [status: number, message: string]>;

export type ApiErrorCode = keyof typeof apiErrors;

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === "string" && Object.hasOwn(apiErrors, value);
}
