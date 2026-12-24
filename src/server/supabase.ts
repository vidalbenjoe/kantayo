import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient, isAuthRetryableFetchError } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { adminAuthCookie, authCookie } from "@/shared/contracts/auth";
import type { Database } from "./database.types";
import { readServerEnv } from "./env";

/** The verified claims in one of our two sign-in cookies, or null. */
async function readClaims(cookieName: string) {
  const env = readServerEnv();
  const store = await cookies();
  const client = createServerClient(
    env.SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookieOptions: { name: cookieName },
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
  const { data, error } = await client.auth.getClaims();
  // If the sign-in service cannot be reached, we do not know who this is. Saying
  // "not signed in" would throw everyone out of their room.
  if (error && isAuthRetryableFetchError(error)) throw error;
  return data?.claims ?? null;
}

/** The person or TV behind this request, or null. */
export const getUserId = async () =>
  (await readClaims(authCookie))?.sub ?? null;

/**
 * Who is signed in to the admin pages. Whether they may do anything there is
 * decided by the database, for every request.
 */
export async function getAdminClaims() {
  const claims = await readClaims(adminAuthCookie);
  if (!claims || claims.is_anonymous) return null;
  // "aal2" means that the second step was done too.
  return { userId: claims.sub, hasSecondStep: claims.aal === "aal2" };
}

let admin: ReturnType<typeof createClient<Database>> | undefined;

/**
 * Bypasses Row Level Security. Only for calling our own functions, and
 * only with a p_user or p_actor that came from the functions above.
 */
export function getDatabase() {
  const env = readServerEnv();
  admin ??= createClient<Database>(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return admin;
}
