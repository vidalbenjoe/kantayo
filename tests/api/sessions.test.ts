import { randomUUID } from "node:crypto";
import { globSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { describe, expect, test } from "vitest";
import type {
  CreatedSession,
  HostCode,
  RoomCode,
} from "@/shared/contracts/sessions";
import { addGuest, addHost, openRoom, Person } from "./client";

const times = <T>(count: number, make: (index: number) => Promise<T>) =>
  Promise.all(Array.from({ length: count }, (_, index) => make(index)));
const codes = (answers: { code: string }[]) =>
  answers.map((a) => a.code).sort();
const wrongPin = (pin: string) => (pin === "000000" ? "000001" : "000000");

describe("joining", () => {
  test("works by PIN and by QR code, and everyone sees each other", async () => {
    const room = await openRoom();
    await addGuest(room, "  Tita   Baby ");
    const other = await Person.create();
    const answer = await other.command("POST", "/sessions/join", {
      token: room.roomToken,
      displayName: "Niño ₱",
    });
    expect(answer.code).toBe("OK");
    const seen = await other.snapshot(room.sessionId);
    expect(seen.members.map((m) => m.displayName)).toEqual([
      "Tita Baby",
      "Niño ₱",
    ]);
    expect(seen.me.role).toBe("guest");
    expect(JSON.stringify(seen)).not.toContain(room.pin);
  });

  test("a room code cannot make a host, nor a host code join", async () => {
    const room = await openRoom();
    const person = await Person.create();
    const claim = await person.command("POST", "/sessions/claim-host", {
      token: room.roomToken,
      displayName: "Ana",
    });
    const join = await person.command("POST", "/sessions/join", {
      token: room.hostToken,
      displayName: "Ana",
    });
    expect([claim.code, join.code]).toEqual(["INVALID_CODE", "INVALID_CODE"]);
  });

  test("the sixth wrong PIN is refused, even with the right one after", async () => {
    const room = await openRoom();
    const person = await Person.create();
    const pin = wrongPin(room.pin);
    for (let attempt = 0; attempt < 5; attempt++) {
      const answer = await person.command("POST", "/sessions/join", {
        pin,
        displayName: "Ana",
      });
      expect(answer.code).toBe("INVALID_CODE");
    }
    const sixth = await person.command("POST", "/sessions/join", {
      pin: room.pin,
      displayName: "Ana",
    });
    expect(sixth.code).toBe("RATE_LIMITED");
    expect(Number(sixth.headers.get("retry-after"))).toBeGreaterThan(500);
  });

  test("a burst of guesses cannot slip past the limit", async () => {
    const room = await openRoom();
    const person = await Person.create();
    const answers = await times(20, () =>
      person.command("POST", "/sessions/join", {
        pin: wrongPin(room.pin),
        displayName: "Ana",
      }),
    );
    expect(answers.filter((a) => a.code === "INVALID_CODE")).toHaveLength(5);
  });

  test("changing identity does not reset the limit for an address", async () => {
    const room = await openRoom();
    const ip = "203.0.113." + Math.floor(Math.random() * 250);
    const people = await times(7, () => Person.create(ip));
    const answers = [];
    for (const person of people) {
      answers.push(
        ...(await times(5, () =>
          person.command("POST", "/sessions/join", {
            pin: wrongPin(room.pin),
            displayName: "Ana",
          }),
        )),
      );
    }
    expect(answers.filter((a) => a.code === "INVALID_CODE")).toHaveLength(30);
  });

  test("changed codes stop working at once", async () => {
    const room = await openRoom();
    const changed = await room.tv.command<RoomCode>(
      "POST",
      `${room.path}/pairing/rotate`,
    );
    const person = await Person.create();
    const attempt = (code: object) =>
      person.command("POST", "/sessions/join", { ...code, displayName: "Ana" });
    expect((await attempt({ pin: room.pin })).code).toBe("INVALID_CODE");
    expect((await attempt({ token: room.roomToken })).code).toBe(
      "INVALID_CODE",
    );
    expect((await attempt({ token: changed.body.data.roomToken })).code).toBe(
      "OK",
    );
  });

  test("a locked room refuses new people but not returning ones", async () => {
    const room = await openRoom();
    const guest = await addGuest(room);
    await room.tv.command("PATCH", room.path, { joiningLocked: true });
    const join = { pin: room.pin, displayName: "Ana" };
    const stranger = await Person.create();
    expect((await stranger.command("POST", "/sessions/join", join)).code).toBe(
      "JOINING_LOCKED",
    );
    expect((await guest.command("POST", "/sessions/join", join)).code).toBe(
      "OK",
    );
  });

  test("retrying the same join adds one person", async () => {
    const room = await openRoom();
    const person = await Person.create();
    const body = { commandId: randomUUID(), pin: room.pin, displayName: "Ana" };
    const answers = await times(10, () =>
      person.call("POST", "/sessions/join", body),
    );
    expect(new Set(codes(answers))).toEqual(new Set(["OK"]));
    expect(new Set(answers.map((a) => a.body.revision)).size).toBe(1);
    expect((await person.snapshot(room.sessionId)).members).toHaveLength(1);
  });

  test("the 51st person finds the room full", { timeout: 60_000 }, async () => {
    const room = await openRoom();
    const people = await times(51, () => Person.create());
    const answers = await Promise.all(
      people.map((person) =>
        person.command("POST", "/sessions/join", {
          pin: room.pin,
          displayName: "Ana",
        }),
      ),
    );
    expect(answers.filter((a) => a.code === "OK")).toHaveLength(50);
    expect(answers.filter((a) => a.code === "ROOM_FULL")).toHaveLength(1);
  });
});

describe("hosting", () => {
  test("when many scan the host code together, one wins", async () => {
    const room = await openRoom();
    const people = await times(8, () => Person.create());
    const answers = await Promise.all(
      people.map((person) =>
        person.command("POST", "/sessions/claim-host", {
          token: room.hostToken,
          displayName: "Ana",
        }),
      ),
    );
    expect(codes(answers).filter((code) => code === "OK")).toHaveLength(1);
  });

  test("a new host code cancels the old one", async () => {
    const room = await openRoom();
    const fresh = await room.tv.command<HostCode>(
      "POST",
      `${room.path}/pairing/host-code`,
    );
    const person = await Person.create();
    const claim = (token: string) =>
      person.command("POST", "/sessions/claim-host", {
        token,
        displayName: "Ana",
      });
    expect((await claim(room.hostToken)).code).toBe("INVALID_CODE");
    expect((await claim(fresh.body.data.hostToken)).code).toBe("OK");
  });

  test("a removed guest stays out, and the room carries on", async () => {
    const room = await openRoom();
    const host = await addHost(room);
    const guest = await addGuest(room);
    const path = `${room.path}/members/${guest.memberId}`;
    expect((await host.command("DELETE", path)).code).toBe("OK");
    const view = await guest.call("GET", `${room.path}/snapshot`);
    const again = await guest.command("POST", "/sessions/join", {
      pin: room.pin,
      displayName: "Ana",
    });
    expect([view.code, again.code]).toEqual(["REMOVED", "REMOVED"]);
    expect((await host.snapshot(room.sessionId)).members).toHaveLength(1);
  });

  test("a host cannot remove themselves", async () => {
    const room = await openRoom();
    const host = await addHost(room);
    const path = `${room.path}/members/${host.memberId}`;
    expect((await host.command("DELETE", path)).code).toBe("NOT_FOUND");
  });

  test("a host who leaves and rejoins is a guest", async () => {
    const room = await openRoom();
    const host = await addHost(room);
    await host.command("POST", `${room.path}/leave`);
    await host.command("POST", "/sessions/join", {
      pin: room.pin,
      displayName: "Jun",
    });
    expect((await host.snapshot(room.sessionId)).me.role).toBe("guest");
  });

  test("the TV and a phone page can share one browser", async () => {
    const room = await openRoom();
    await room.tv.command("POST", "/sessions/join", {
      pin: room.pin,
      displayName: "Laptop",
    });
    const asTv = await room.tv.snapshot(room.sessionId, "display");
    const asPerson = await room.tv.snapshot(room.sessionId);
    expect([asTv.me.role, asPerson.me.role]).toEqual(["display", "guest"]);
    expect(asTv.members).toHaveLength(1);
  });

  test("settings change only what was sent", async () => {
    const room = await openRoom();
    await room.tv.command("PATCH", room.path, { maxActivePerGuest: 5 });
    await room.tv.command("PATCH", room.path, { reservationsLocked: true });
    const { session } = await room.tv.snapshot(room.sessionId, "display");
    expect(session).toMatchObject({
      name: "Pasko",
      rules: {
        joiningLocked: false,
        reservationsLocked: true,
        maxActivePerGuest: 5,
        allowDuplicateSongs: false,
      },
    });
  });

  test("ending closes the room and its codes for everyone", async () => {
    const room = await openRoom();
    const guest = await addGuest(room);
    await room.tv.command("POST", `${room.path}/end`);
    const view = await guest.call("GET", `${room.path}/snapshot`);
    const late = await Person.create();
    const join = await late.command("POST", "/sessions/join", {
      token: room.roomToken,
      displayName: "Ana",
    });
    expect([view.status, view.code]).toEqual([410, "SESSION_ENDED"]);
    expect(join.code).toBe("INVALID_CODE");
  });
});

describe("requests", () => {
  test("another website cannot act for someone", async () => {
    const room = await openRoom();
    const answer = await room.tv.call(
      "POST",
      `${room.path}/end`,
      { commandId: randomUUID() },
      { origin: "https://evil.example" },
    );
    expect(answer.code).toBe("BAD_ORIGIN");
  });

  test("a made-up sign-in is refused", async () => {
    const forged = [
      { alg: "HS256" },
      { sub: randomUUID(), role: "authenticated", exp: 9e9 },
    ]
      .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
      .join(".");
    const session = {
      access_token: `${forged}.AAAA`,
      refresh_token: "x",
      expires_at: 9e9,
      token_type: "bearer",
      user: {},
    };
    const cookie = `kantayo-auth=base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
    const answer = await new Person().call(
      "POST",
      "/sessions",
      { commandId: randomUUID(), name: "x" },
      { cookie },
    );
    expect(answer.code).toBe("NOT_AUTHENTICATED");
  });

  test.each([
    ["an empty name", { name: "   " }],
    ["a name that is too long", { name: "x".repeat(61) }],
    ["hidden direction marks", { name: "a\u202Eb" }],
    ["unknown fields", { name: "x", admin: true }],
    ["a bad command id", { name: "x", commandId: "1" }],
  ])("%s is refused", async (_, body) => {
    const person = await Person.create();
    expect((await person.command("POST", "/sessions", body)).code).toBe(
      "INVALID_INPUT",
    );
  });

  test("one person cannot open more than five rooms an hour", async () => {
    const person = await Person.create();
    const answers = await times(8, () =>
      person.command<CreatedSession>("POST", "/sessions", { name: "x" }),
    );
    expect(answers.filter((a) => a.code === "OK")).toHaveLength(5);
    expect(answers.filter((a) => a.code === "RATE_LIMITED")).toHaveLength(3);
  });

  test("no server secret reaches a browser", () => {
    const secrets = [
      process.env.SUPABASE_SECRET_KEY!,
      process.env.PAIRING_TOKEN_SECRET!,
    ];
    const files = globSync([".next/static/**/*.*", "public/**/*.*"]);
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      const text = readFileSync(file, "latin1");
      expect([file, secrets.some((secret) => text.includes(secret))]).toEqual([
        file,
        false,
      ]);
    }
  });

  test("the public key opens nothing in the database", async () => {
    const client = createClient(
      process.env.SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false } },
    );
    await client.auth.signInAnonymously();
    for (const table of [
      "karaoke_sessions",
      "session_pairings",
      "session_members",
      "command_log",
      "rate_limits",
    ]) {
      const { data, error } = await client.from(table).select();
      expect([table, data, error?.code]).toEqual([table, null, "42501"]);
    }
    const { error } = await client.rpc("cmd_create_session", {
      p_user: randomUUID(),
      p_command: randomUUID(),
      p_name: "x",
      p_ip: "x",
    });
    expect(error?.code).toBe("42501");
  });
});
