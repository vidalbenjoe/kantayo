import { apiErrors, isApiErrorCode } from "@/shared/contracts/errors";
import type { ApiFailure, ApiSuccess } from "@/shared/contracts/sessions";

// Used by both the phone pages and the TV player, so it must run on Chromium 63.

export class ApiProblem extends Error {
  constructor(
    /** An API error code, or "OFFLINE" when the server was not reached. */
    readonly code: string,
    message: string,
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}

/** crypto.randomUUID needs https, which local testing on a TV does not have. */
export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
  return hex.join("").replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
}

let serverOffset = 0;

/** The server's time. Screens' own clocks can be minutes off. */
export const serverNow = () => Date.now() + serverOffset;

async function request<T>(method: string, path: string, body?: object) {
  const asked = Date.now();
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      credentials: "same-origin",
      headers: body ? { "Content-Type": "application/json" } : {},
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw offline();
  }
  const answer: unknown = await response.json().catch(() => null);
  if (response.ok && answer) {
    const { serverTime } = answer as ApiSuccess<T>;
    // The server answered about halfway between asking and hearing back.
    serverOffset = Date.parse(serverTime) - (asked + Date.now()) / 2;
    return answer as ApiSuccess<T>;
  }

  const failure = (answer as ApiFailure | null)?.error;
  if (!failure) throw offline();
  throw new ApiProblem(
    failure.code,
    isApiErrorCode(failure.code) ? apiErrors[failure.code][1] : failure.message,
    failure.details.retryAfter,
  );
}

const offline = () =>
  new ApiProblem("OFFLINE", "No connection. Check the internet and try again.");

export const get = <T>(path: string) => request<T>("GET", path);
/** For requests that are harmless to repeat. Commands use send. */
export const post = <T>(path: string, body?: object) =>
  request<T>("POST", path, body);

export const patch = <T>(path: string, body: object) =>
  request<T>("PATCH", path, body);

/**
 * Sends a command. If the answer is lost, it tries again with the same id, and
 * the server makes sure that the command still happens only once.
 */
export async function send<T>(method: string, path: string, body: object = {}) {
  const command = { commandId: newId(), ...body };
  for (let attempt = 1; ; attempt++) {
    try {
      return await request<T>(method, path, command);
    } catch (error) {
      const lost = error instanceof ApiProblem && error.code === "OFFLINE";
      if (!lost || attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 500));
    }
  }
}

/** Codes that mean this device is no longer in the room. */
export const isGone = (code: string) =>
  [
    "SESSION_ENDED",
    "NOT_A_MEMBER",
    "REMOVED",
    "NOT_FOUND",
    "NOT_AUTHENTICATED",
  ].includes(code);
