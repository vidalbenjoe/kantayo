import "server-only";
import { z } from "zod";
import { parseEnv, publicEnvSchema } from "@/shared/lib/public-env";

const serverEnvSchema = publicEnvSchema.extend({
  SUPABASE_SECRET_KEY: z.string().startsWith("sb_secret_"),
});

export function readServerEnv() {
  return parseEnv(serverEnvSchema, process.env);
}
