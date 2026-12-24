import "server-only";
import { z } from "zod";
import { parseEnv, publicEnvSchema } from "@/shared/lib/public-env";

const serverEnvSchema = publicEnvSchema.extend({
  SUPABASE_URL: z.url(),
  SUPABASE_SECRET_KEY: z.string().startsWith("sb_secret_"),
  PAIRING_TOKEN_SECRET: z.string().min(32),
  /** Optional. Without it, rooms take YouTube links but cannot search. */
  YOUTUBE_API_KEY: z.string().trim().optional(),
});

let cached: z.output<typeof serverEnvSchema> | undefined;

export function readServerEnv() {
  cached ??= parseEnv(serverEnvSchema, process.env);
  return cached;
}
