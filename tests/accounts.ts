import { execFileSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";

// Accounts for tests, in the local database only. Every one is new and random.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export type Account = { email: string; password: string; userId: string };

const psql = (statement: string) =>
  execFileSync("docker", [
    ...["exec", "supabase_db_kantayo", "psql", "-U", "postgres", "-qAt"],
    ...["-v", "ON_ERROR_STOP=1", "-c", statement],
  ]);

/**
 * Takes away what the admin tests made, and nothing else, as real songs may be in
 * the same database. Their titles hold a random word that starts with Zq, Zw or
 * Zi, their artist is an invented one, and their accounts are test-…
 */
export function removeTestData() {
  psql(`delete from public.songs where title ~ '^(Awit )?Z[qwi][0-9a-z]{8}'
    and artist ~ '^(Koro|Iba)( Pansubok| [0-9]+)?$'
    and not exists (select 1 from public.queue_items q where q.song_id = songs.id)`);
  psql(`delete from public.rights_records r where (licensor in ('Test', 'Ends') or licensor ~ '^Studio Zw[0-9a-z]{8}')
    and not exists (select 1 from public.media_sources m where m.rights_record_id = r.id)`);
  psql(
    `delete from auth.users where email ~ '^test-[0-9a-f]{16}@example[.]com$'`,
  );
}

export async function createAccount(role: "admin" | "editor" | null) {
  const email = `test-${randomBytes(8).toString("hex")}@example.com`;
  const password = randomBytes(18).toString("base64url");
  const answer = await fetch(`${process.env.SUPABASE_URL}/auth/v1/signup`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    },
    body: JSON.stringify({ email, password }),
  });
  if (!answer.ok) throw new Error(await answer.text());
  const { user } = (await answer.json()) as { user: { id: string } };
  if (role) {
    psql(
      `insert into public.app_admins (user_id, role) values ('${user.id}', '${role}')`,
    );
  }
  return { email, password, userId: user.id };
}

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** What an authenticator app would show now. RFC 6238. */
export function oneTimeCode(secret: string, now = Date.now()) {
  let bits = "";
  for (const letter of secret.replace(/=+$/, "")) {
    bits += alphabet.indexOf(letter).toString(2).padStart(5, "0");
  }
  const key = Buffer.from(
    (bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)),
  );
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)));
  const hash = createHmac("sha1", key).update(counter).digest();
  const start = hash[19]! & 15;
  const number = hash.readUInt32BE(start) & 0x7fffffff;
  return String(number % 1_000_000).padStart(6, "0");
}
