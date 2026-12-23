import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { z } from "zod";
import {
  apiErrors,
  isApiErrorCode,
  type ApiErrorCode,
} from "@/shared/contracts/errors";
import { readServerEnv } from "./env";
import { getUserId } from "./supabase";

export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    readonly details: { retryAfter?: number } = {},
  ) {
    super(code);
  }
}

/** What every database command returns. */
const commandResult = z.union([
  z.object({ ok: z.literal(true), revision: z.number(), data: z.unknown() }),
  z.object({
    ok: z.literal(false),
    code: z.string(),
    details: z.object({ retryAfter: z.number().optional() }),
  }),
]);

/** Turns a database answer into data, or into the matching API error. */
export function unwrap<T extends z.ZodType>(
  answer: { data: unknown; error: { message: string } | null },
  schema: T,
): { data: z.output<T>; revision: number } {
  if (answer.error) throw new Error(`Database: ${answer.error.message}`);
  const result = commandResult.parse(answer.data);
  if (!result.ok) {
    if (!isApiErrorCode(result.code)) {
      throw new Error(`Unknown database code ${result.code}`);
    }
    throw new ApiError(result.code, result.details);
  }
  return { data: schema.parse(result.data), revision: result.revision };
}

type Caller = { userId: string; ipHash: string };

/**
 * Wraps a route: checks where the request came from and who sent it, then turns
 * the result or any error into the standard response.
 */
export function apiRoute<P = Record<string, never>>(
  handler: (
    request: Request,
    caller: Caller,
    params: P,
  ) => Promise<{ data: unknown; revision: number }>,
) {
  return async (request: Request, context: { params: Promise<P> }) => {
    const requestId = `req_${randomUUID()}`;
    const started = Date.now();
    let code: ApiErrorCode | "OK" = "OK";
    let response: Response;

    try {
      if (request.method !== "GET") checkOrigin(request);
      const userId = await getUserId();
      if (!userId) throw new ApiError("NOT_AUTHENTICATED");
      const { data, revision } = await handler(
        request,
        { userId, ipHash: hashIp(request) },
        await context.params,
      );
      response = Response.json({
        data,
        revision,
        serverTime: new Date().toISOString(),
      });
    } catch (error) {
      const failure = toApiError(error);
      code = failure.code;
      if (code === "INTERNAL") {
        console.error(JSON.stringify({ requestId, error: String(error) }));
      }
      const [status, message] = apiErrors[code];
      const { details } = failure;
      response = Response.json(
        { error: { code, message, details, requestId } },
        { status },
      );
      if (details.retryAfter) {
        response.headers.set("Retry-After", String(details.retryAfter));
      }
    }

    response.headers.set("Cache-Control", "no-store");
    // The path holds a room id at most. Never log bodies, names or codes.
    console.log(
      JSON.stringify({
        requestId,
        method: request.method,
        path: new URL(request.url).pathname,
        code,
        ms: Date.now() - started,
      }),
    );
    return response;
  };
}

function toApiError(error: unknown) {
  if (error instanceof ApiError) return error;
  return new ApiError("INTERNAL");
}

function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) {
    throw new ApiError("BAD_ORIGIN");
  }
}

/** Limits need to recognise an address again, not to know it. */
function hashIp(request: Request) {
  // Vercel sets this header itself. Another host must do the same.
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return createHmac("sha256", readServerEnv().PAIRING_TOKEN_SECRET)
    .update(`ip:${ip ?? "unknown"}`)
    .digest("base64url")
    .slice(0, 22);
}

export async function readBody<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<z.output<T>> {
  // Reading fails when a phone drops off halfway, which is not our error.
  const text = await request.text().catch(() => {
    throw new ApiError("INVALID_INPUT");
  });
  if (text.length > 10_000) throw new ApiError("INVALID_INPUT");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new ApiError("INVALID_INPUT");
  }
  const result = schema.safeParse(body);
  if (!result.success) throw new ApiError("INVALID_INPUT");
  return result.data;
}

/** Ids in the address. A malformed one is simply not found. */
export function readId(value: string) {
  if (!z.uuid().safeParse(value).success) throw new ApiError("NOT_FOUND");
  return value;
}
