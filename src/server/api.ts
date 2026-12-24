import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { connection } from "next/server";
import { z } from "zod";
import {
  apiErrors,
  isApiErrorCode,
  type ApiErrorCode,
} from "@/shared/contracts/errors";
import { readServerEnv } from "./env";
import { getAdminClaims, getUserId } from "./supabase";

export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    readonly details: { retryAfter?: number; limit?: number } = {},
  ) {
    super(code);
  }
}

/** What every database function returns. Only rooms have a revision. */
const functionResult = z.union([
  z.object({
    ok: z.literal(true),
    revision: z.number().optional(),
    data: z.unknown(),
  }),
  z.object({
    ok: z.literal(false),
    code: z.string(),
    details: z.object({
      retryAfter: z.number().optional(),
      limit: z.number().optional(),
    }),
  }),
]);

type DatabaseAnswer = { data: unknown; error: { message: string } | null };

/** Turns a database answer into data, or into the matching API error. */
export function unwrapData<T extends z.ZodType>(
  answer: DatabaseAnswer,
  schema: T,
): z.output<T> {
  return schema.parse(readAnswer(answer).data);
}

/** The same for rooms, whose answers also say how far the room has moved. */
export function unwrap<T extends z.ZodType>(answer: DatabaseAnswer, schema: T) {
  const { data, revision } = readAnswer(answer);
  if (revision === undefined) throw new Error("Database: no revision");
  return { data: schema.parse(data) as z.output<T>, revision };
}

function readAnswer(answer: DatabaseAnswer) {
  if (answer.error) throw new Error(`Database: ${answer.error.message}`);
  const result = functionResult.parse(answer.data);
  if (result.ok) return result;
  if (!isApiErrorCode(result.code)) {
    throw new Error(`Unknown database code ${result.code}`);
  }
  throw new ApiError(result.code, result.details);
}

type Caller = { userId: string; ipHash: string };
type Result = { data: unknown; revision?: number };

/**
 * Wraps a route for people in a browser we know: checks where the request came
 * from and who sent it, then turns the result or error into a response.
 */
export function apiRoute<P = Record<string, never>>(
  handler: (request: Request, caller: Caller, params: P) => Promise<Result>,
) {
  return (request: Request, context: { params: Promise<P> }) =>
    respond(request, "no-store", async () => {
      if (request.method !== "GET") checkOrigin(request);
      const userId = await getUserId();
      if (!userId) throw new ApiError("NOT_AUTHENTICATED");
      return handler(
        request,
        { userId, ipHash: hashIp(request) },
        await context.params,
      );
    });
}

/** Wraps a route for admins, who must have signed in with both steps. */
export function adminRoute<P = Record<string, never>>(
  handler: (request: Request, actorId: string, params: P) => Promise<Result>,
) {
  return (request: Request, context: { params: Promise<P> }) =>
    respond(request, "no-store", async () => {
      if (request.method !== "GET") checkOrigin(request);
      const claims = await getAdminClaims();
      if (!claims) throw new ApiError("NOT_AUTHENTICATED");
      if (!claims.hasSecondStep) throw new ApiError("MFA_REQUIRED");
      return handler(request, claims.userId, await context.params);
    });
}

/**
 * Wraps a route that is the same for everyone. It never looks at who is asking,
 * so the network may keep the answer for a short while.
 */
export function publicApiRoute(
  cacheSeconds: number,
  handler: (request: Request, ipHash: string) => Promise<Result>,
) {
  return (request: Request) =>
    respond(
      request,
      `public, max-age=0, s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds}`,
      () => handler(request, hashIp(request)),
    );
}

async function respond(
  request: Request,
  cacheControl: string,
  handle: () => Promise<Result>,
) {
  const requestId = `req_${randomUUID()}`;
  const started = Date.now();
  let code: ApiErrorCode | "OK" = "OK";
  let response: Response;

  // Without this, Next.js tries to answer once while building the app.
  await connection();

  try {
    const { data, revision } = await handle();
    response = Response.json({
      data,
      revision,
      serverTime: new Date().toISOString(),
    });
    response.headers.set("Cache-Control", cacheControl);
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
    response.headers.set("Cache-Control", "no-store");
    if (details.retryAfter) {
      response.headers.set("Retry-After", String(details.retryAfter));
    }
  }

  // The path holds a room id at most. Never log bodies, searches, names or codes.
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
  longest = 10_000,
): Promise<z.output<T>> {
  // Reading fails when a phone drops off halfway, which is not our error.
  const text = await request.text().catch(() => {
    throw new ApiError("INVALID_INPUT");
  });
  if (text.length > longest) throw new ApiError("INVALID_INPUT");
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

export function readQuery<T extends z.ZodType>(request: Request, schema: T) {
  const { searchParams } = new URL(request.url);
  const result = schema.safeParse(Object.fromEntries(searchParams));
  if (!result.success) throw new ApiError("INVALID_INPUT");
  return result.data;
}

/** Ids in the address. A malformed one is simply not found. */
export function readId(value: string) {
  if (!z.uuid().safeParse(value).success) throw new ApiError("NOT_FOUND");
  return value;
}
