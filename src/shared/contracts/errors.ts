/** Every error the API can return, with its status and a plain message. */
export const apiErrors = {
  INVALID_INPUT: [400, "Something in that request was not right."],
  NOT_AUTHENTICATED: [401, "Please reload the page and try again."],
  BAD_ORIGIN: [403, "This request came from another site."],
  NOT_A_MEMBER: [403, "You are not in this room."],
  REMOVED: [403, "The host removed you from this room."],
  HOST_ONLY: [403, "Only the host can do that."],
  DISPLAY_ONLY: [403, "Only the TV can do that."],
  NOT_FOUND: [404, "That is no longer here."],
  INVALID_CODE: [404, "That code does not work. Check the TV and try again."],
  JOINING_LOCKED: [409, "The host has locked the room."],
  ROOM_FULL: [409, "This room is full."],
  SESSION_ENDED: [410, "This session has ended."],
  RATE_LIMITED: [429, "Too many tries. Please wait a little."],
  INTERNAL: [500, "Something went wrong on our side. Please try again."],
} as const satisfies Record<string, readonly [status: number, message: string]>;

export type ApiErrorCode = keyof typeof apiErrors;

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === "string" && Object.hasOwn(apiErrors, value);
}
