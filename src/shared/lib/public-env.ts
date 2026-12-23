import { z } from "zod";

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .startsWith("sb_publishable_"),
});

export function parseEnv<T extends z.ZodType>(
  schema: T,
  values: unknown,
): z.output<T> {
  const result = schema.safeParse(values);
  if (result.success) return result.data;
  // Name the variables, never their values.
  const names = [...new Set(result.error.issues.map((i) => i.path.join(".")))];
  throw new Error(
    `Missing or invalid environment variables: ${names.join(", ")}. See README.md.`,
  );
}

// Next.js replaces each name literally, so they cannot be read in a loop.
export function readPublicEnv() {
  return parseEnv(publicEnvSchema, {
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}
