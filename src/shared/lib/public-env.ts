import { z } from "zod";

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.url(),
  // A path means the app itself passes requests on to Supabase, which lets
  // phones and TVs on the same Wi-Fi use a local database.
  NEXT_PUBLIC_SUPABASE_URL: z.union([z.url(), z.string().regex(/^\/[a-z]+$/)]),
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
