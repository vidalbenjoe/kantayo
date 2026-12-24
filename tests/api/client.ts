import { randomInt, randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Song, SongPage } from "@/shared/contracts/catalog";
import type {
  ApiFailure,
  ApiSuccess,
  CreatedSession,
  JoinedSession,
  SessionSnapshot,
} from "@/shared/contracts/sessions";
import { createAccount, oneTimeCode } from "../accounts";
import { baseUrl } from "./server";

process.loadEnvFile(".env.local");
const supabaseUrl = process.env.SUPABASE_URL!;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

export type Answer<T> = {
  status: number;
  code: string;
  body: ApiSuccess<T> & ApiFailure;
  headers: Headers;
};

const randomIp = () =>
  `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;

/** A browser: its own cookies and network address. */
export class Person {
  private cookies = new Map<string, string>();
  /** For live channels, as a browser would open them. */
  supabase!: SupabaseClient;
  constructor(readonly ip = randomIp()) {}

  static async create(ip?: string) {
    const person = new Person(ip);
    const client = person.openAuth("kantayo-auth");
    const { error } = await client.auth.signInAnonymously();
    if (error) throw error;
    person.supabase = client;
    return person;
  }

  /** Signs in to the admin pages, with both steps unless told otherwise. */
  static async admin(role: "admin" | "editor" | null, bothSteps = true) {
    const person = new Person();
    const { auth } = person.openAuth("kantayo-admin");
    const account = await createAccount(role);
    const signedIn = await auth.signInWithPassword(account);
    if (signedIn.error) throw signedIn.error;
    if (!bothSteps) return person;
    const added = await auth.mfa.enroll({ factorType: "totp" });
    if (added.error) throw added.error;
    const { error } = await auth.mfa.challengeAndVerify({
      factorId: added.data.id,
      code: oneTimeCode(added.data.totp.secret),
    });
    if (error) throw error;
    return person;
  }

  private openAuth(cookieName: string): SupabaseClient {
    return createServerClient(supabaseUrl, publishableKey, {
      cookieOptions: { name: cookieName },
      cookies: {
        getAll: () =>
          [...this.cookies].map(([name, value]) => ({ name, value })),
        setAll: (changed) =>
          changed.forEach(({ name, value }) => this.cookies.set(name, value)),
      },
    });
  }

  async call<T = unknown>(
    method: string,
    path: string,
    body?: object,
    headers: Record<string, string> = {},
  ): Promise<Answer<T>> {
    const response = await fetch(`${baseUrl}/api/v1${path}`, {
      method,
      headers: {
        origin: baseUrl,
        "content-type": "application/json",
        "x-forwarded-for": this.ip,
        cookie: [...this.cookies]
          .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
          .join("; "),
        ...headers,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const answer = (await response.json()) as ApiSuccess<T> & ApiFailure;
    return {
      status: response.status,
      code: answer.error?.code ?? "OK",
      body: answer,
      headers: response.headers,
    };
  }

  /** Sends a command with a fresh id unless the body brings its own. */
  command<T = unknown>(method: string, path: string, body: object = {}) {
    return this.call<T>(method, path, { commandId: randomUUID(), ...body });
  }

  async snapshot(sessionId: string, as = "person") {
    const answer = await this.call<SessionSnapshot>(
      "GET",
      `/sessions/${sessionId}/snapshot?as=${as}`,
    );
    return answer.body.data;
  }
}

export async function openRoom() {
  const tv = await Person.create();
  const created = await tv.command<CreatedSession>("POST", "/sessions", {
    name: "Pasko",
  });
  if (created.code !== "OK") throw new Error(created.code);
  const leaseId = randomUUID();
  await tv.command(
    "POST",
    `/sessions/${created.body.data.sessionId}/player/claim`,
    { leaseId, takeover: false },
  );
  return {
    tv,
    /** Makes the TV the screen that plays. */
    leaseId,
    ...created.body.data,
    path: `/sessions/${created.body.data.sessionId}`,
  };
}

export type Room = Awaited<ReturnType<typeof openRoom>>;

export async function addGuest(room: Room, displayName = "Tita Baby") {
  const guest = await Person.create();
  const joined = await guest.command<JoinedSession>("POST", "/sessions/join", {
    pin: room.pin,
    displayName,
  });
  if (joined.code !== "OK") throw new Error(joined.code);
  const { me } = await guest.snapshot(room.sessionId);
  return Object.assign(guest, { memberId: me.memberId });
}

export async function addHost(room: Room, displayName = "Kuya Jun") {
  const host = await Person.create();
  const claimed = await host.command("POST", "/sessions/claim-host", {
    token: room.hostToken,
    displayName,
  });
  if (claimed.code !== "OK") throw new Error(claimed.code);
  const { me } = await host.snapshot(room.sessionId);
  return Object.assign(host, { memberId: me.memberId });
}

/**
 * Different songs from the invented sample songbook, all with a video file.
 * Skips songs from YouTube, which a developer may have added.
 */
export async function someSongs(count: number) {
  const person = new Person();
  const songs: Song[] = [];
  let cursor: string | null = "";
  do {
    const answer: Answer<SongPage> = await person.call(
      "GET",
      `/songs${cursor ? `?cursor=${cursor}` : ""}`,
    );
    songs.push(...answer.body.data.songs.filter((song) => !song.isYouTube));
    cursor = answer.body.data.nextCursor;
  } while (cursor && songs.length < count);
  return songs.slice(0, count);
}
