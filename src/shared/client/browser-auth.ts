import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { authCookie } from "@/shared/contracts/auth";

let client: SupabaseClient | undefined;

/** Used for sign-in and live messages only, never for data. */
export function getClient() {
  // Next.js and Vite replace these names when building.
  client ??= createBrowserClient(
    new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!, location.origin).href,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { cookieOptions: { name: authCookie } },
  );
  return client;
}

/**
 * Gives this browser an anonymous identity if it has none. It must run in the
 * browser: from the server, every guest would share one address and its limit.
 */
export async function ensureSignedIn() {
  const { auth } = getClient();
  const { data } = await auth.getSession();
  if (data.session) return;
  const { error } = await auth.signInAnonymously();
  if (error) throw error;
}
