import { randomInt, randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SongPage } from "@/shared/contracts/catalog";
import type {
  ApiFailure,
  ApiSuccess,
  CreatedSession,
  JoinedSession,
  SessionSnapshot,
} from "@/shared/contracts/sessions";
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
    const client = createServerClient(supabaseUrl, publishableKey, {
      cookieOptions: { name: "kantayo-auth" },
      cookies: {
        getAll: () =>
          [...person.cookies].map(([name, value]) => ({ name, value })),
        setAll: (changed) =>
          changed.forEach(({ name, value }) => person.cookies.set(name, value)),
      },
    });
    const { error } = await client.auth.signInAnonymously();
    if (error) throw error;
    person.supabase = client;
    return person;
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

/** Different songs from the invented sample songbook. */
export async function someSongs(count: number) {
  const { body } = await new Person().call<SongPage>("GET", "/songs");
  return body.data.songs.slice(0, count);
}
