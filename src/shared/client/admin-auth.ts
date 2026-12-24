import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminAuthCookie } from "@/shared/contracts/auth";

let client: SupabaseClient | undefined;

/** Signs in admins, apart from the identity that this browser has in rooms. */
export function getAdminAuth() {
  client ??= createBrowserClient(
    new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!, location.origin).href,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    // Not shared with the client for rooms, which has another cookie
    { cookieOptions: { name: adminAuthCookie }, isSingleton: false },
  );
  return client.auth;
}
