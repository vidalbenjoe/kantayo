import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { authCookie } from "@/shared/contracts/auth";
import type { Database } from "./database.types";
import { readServerEnv } from "./env";

/** The verified user behind this request, or null. */
export async function getUserId() {
  const env = readServerEnv();
  const store = await cookies();
  const client = createServerClient(
    env.SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookieOptions: { name: authCookie },
      cookies: {
        getAll: () => store.getAll(),
        setAll: (changed) => {
          for (const { name, value, options } of changed) {
            store.set(name, value, options);
          }
        },
      },
    },
  );
  // getClaims checks the token's signature. getSession would not.
  const { data } = await client.auth.getClaims();
  return data?.claims.sub ?? null;
}

let admin: ReturnType<typeof createClient<Database>> | undefined;

/**
 * Bypasses Row Level Security. Only for calling cmd_* and get_* functions, and
 * only with a p_user that came from getUserId.
 */
export function getDatabase() {
  const env = readServerEnv();
  admin ??= createClient<Database>(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return admin;
}
