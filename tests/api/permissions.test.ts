import { globSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import type { Reservation } from "@/shared/contracts/queue";
import {
  addGuest,
  addHost,
  openRoom,
  Person,
  someSongs,
  type Room,
} from "./client";

// Who may use each endpoint. A new endpoint without a row here fails the first
// test. Columns: the answer each kind of caller gets.
type Expected = Record<
  "visitor" | "stranger" | "removed" | "guest" | "host" | "display",
  string
>;
const members = { guest: "OK", host: "OK", display: "OK" };
const outsiders = {
  visitor: "NOT_AUTHENTICATED",
  stranger: "NOT_A_MEMBER",
  removed: "NOT_A_MEMBER",
};
const hostOnly = {
  ...outsiders,
  guest: "HOST_ONLY",
  host: "OK",
  display: "OK",
};
const everyone = { visitor: "OK", stranger: "OK", removed: "OK", ...members };
const displayOnly = {
  ...outsiders,
  guest: "DISPLAY_ONLY",
  host: "DISPLAY_ONLY",
  display: "OK",
};
const anySignedIn = {
  visitor: "NOT_AUTHENTICATED",
  stranger: "OK",
  removed: "OK",
  ...members,
};

type Target = {
  room: Room;
  memberId: string;
  /** The target's waiting song, and one that nobody has reserved. */
  itemId: string;
  freeSongId: string;
};
const rows: Record<
  string,
  {
    expect: Expected;
    body?: (t: Target) => object;
    query?: (t: Target) => string;
    /** Harmless to repeat, so it is not a command. */
    noCommandId?: boolean;
  }
> = {
  "GET /songs": { expect: everyone },
  "GET /catalog/filters": { expect: everyone },
  "GET /me/favorites": { expect: anySignedIn },
  "GET /me/recent": { expect: anySignedIn },
  "PUT /me/favorites/[songId]": { expect: anySignedIn },
  "DELETE /me/favorites/[songId]": { expect: anySignedIn },
  "POST /sessions/[sessionId]/youtube-search": {
    expect: { ...outsiders, ...members },
    // Saved in the sample data, so Google is not asked.
    body: () => ({ q: "YouTube Player Demo" }),
    noCommandId: true,
  },
  "POST /sessions/[sessionId]/youtube-songs": {
    expect: { ...outsiders, ...members },
    // In the sample songbook, so YouTube itself is not asked.
    body: () => ({ videoId: "M7lc1UVf-VE" }),
    noCommandId: true,
  },
  "POST /sessions": { expect: anySignedIn, body: () => ({ name: "New" }) },
  "POST /sessions/join": {
    expect: { ...anySignedIn, removed: "REMOVED" },
    body: ({ room }) => ({ pin: room.pin, displayName: "Ana" }),
  },
  "POST /sessions/claim-host": {
    expect: anySignedIn,
    body: ({ room }) => ({ token: room.hostToken, displayName: "Ana" }),
  },
  "PATCH /sessions/[sessionId]": {
    expect: hostOnly,
    body: () => ({ joiningLocked: true }),
  },
  "GET /sessions/[sessionId]/snapshot": {
    expect: {
      ...outsiders,
      ...members,
      removed: "REMOVED",
      // Without ?as=display, the TV is not a person in the room.
      display: "NOT_A_MEMBER",
    },
  },
  "POST /sessions/[sessionId]/heartbeat": {
    expect: {
      ...outsiders,
      ...members,
      removed: "REMOVED",
      display: "NOT_A_MEMBER",
    },
  },
  "GET /sessions/[sessionId]/pairing": { expect: hostOnly },
  "POST /sessions/[sessionId]/pairing/rotate": { expect: hostOnly },
  "POST /sessions/[sessionId]/pairing/host-code": { expect: displayOnly },
  "PATCH /sessions/[sessionId]/members/me": {
    expect: { ...outsiders, ...members, display: "NOT_FOUND" },
    body: () => ({ displayName: "Ana" }),
  },
  "PATCH /sessions/[sessionId]/members/[memberId]": {
    expect: hostOnly,
    body: () => ({ displayName: "Ana" }),
  },
  "DELETE /sessions/[sessionId]/members/[memberId]": { expect: hostOnly },
  "POST /sessions/[sessionId]/queue": {
    expect: { ...outsiders, ...members },
    body: ({ freeSongId }) => ({ songId: freeSongId }),
  },
  // The reservation belongs to somebody else.
  "DELETE /sessions/[sessionId]/queue/[itemId]": { expect: hostOnly },
  "POST /sessions/[sessionId]/queue/[itemId]/move": {
    expect: hostOnly,
    body: () => ({ afterItemId: null }),
  },
  // The TV's own reports. A host's skip is covered in queue.test.ts.
  "POST /sessions/[sessionId]/playback/advance": {
    expect: displayOnly,
    body: ({ room }) => ({
      expectedPlaybackId: null,
      reason: "start",
      leaseId: room.leaseId,
    }),
  },
  "POST /sessions/[sessionId]/playback/control": {
    expect: hostOnly,
    body: () => ({ action: "mute" }),
  },
  "POST /sessions/[sessionId]/player/claim": {
    expect: displayOnly,
    body: ({ room }) => ({ leaseId: room.leaseId, takeover: true }),
  },
  "POST /sessions/[sessionId]/player/report": {
    expect: displayOnly,
    noCommandId: true,
    body: ({ room }) => ({
      leaseId: room.leaseId,
      playbackId: null,
      status: "playing",
      positionMs: 0,
    }),
  },
  // Nothing plays in this room, so even the TV finds no media.
  "GET /sessions/[sessionId]/player/media": {
    expect: { ...displayOnly, display: "SONG_UNAVAILABLE" },
    query: ({ room }) =>
      `?leaseId=${room.leaseId}&playbackId=${room.sessionId}`,
  },
  "POST /sessions/[sessionId]/leave": {
    expect: { ...outsiders, ...members, display: "NOT_FOUND" },
  },
  "POST /sessions/[sessionId]/end": { expect: hostOnly },
};

test("every endpoint has a row", () => {
  // Endpoints for admins have their own table, in admin.test.ts.
  const files = globSync("src/app/api/v1/**/route.ts").filter(
    (file) => !/[\\/]admin[\\/]/.test(file),
  );
  const found = files.flatMap((file) => {
    const path = file
      .replaceAll("\\", "/")
      .replace("src/app/api/v1", "")
      .replace("/route.ts", "");
    return [
      ...readFileSync(file, "utf8").matchAll(
        /export (?:const|async function|function) (GET|POST|PUT|PATCH|DELETE)\b/g,
      ),
    ].map((match) => `${match[1]} ${path}`);
  });
  expect(found.sort()).toEqual(Object.keys(rows).sort());
});

// Each cell gets its own room, so that one caller cannot affect the next.
const callers = Object.keys(
  rows["POST /sessions"]!.expect,
) as (keyof Expected)[];
test.concurrent.each(
  Object.entries(rows).flatMap(([endpoint, row]) =>
    callers.map((caller) => [endpoint, caller, row] as const),
  ),
)("%s as %s", { timeout: 30_000 }, async (endpoint, caller, row) => {
  const room = await openRoom();
  const target = await addGuest(room, "Target");
  const [song, freeSong] = await someSongs(2);
  const reserved = await target.command<Reservation>(
    "POST",
    `${room.path}/queue`,
    { songId: song!.id },
  );
  // The host needs the one-time code, unless this test is about that code.
  let person: Person;
  if (caller === "visitor") person = new Person();
  else if (caller === "stranger") person = await Person.create();
  else if (caller === "display") person = room.tv;
  else if (caller === "host") person = await addHost(room);
  else person = await addGuest(room, "Caller");
  if (caller === "removed") {
    const { memberId } = person as Person & { memberId: string };
    await room.tv.command("DELETE", `${room.path}/members/${memberId}`);
  }
  if (caller === "host" && endpoint === "POST /sessions/claim-host") {
    const fresh = await room.tv.command<{ hostToken: string }>(
      "POST",
      `${room.path}/pairing/host-code`,
    );
    room.hostToken = fresh.body.data.hostToken;
  }

  const [method, pattern] = endpoint.split(" ") as [string, string];
  const path = pattern
    .replace("[sessionId]", room.sessionId)
    .replace("[memberId]", target.memberId)
    .replace("[itemId]", reserved.body.data.itemId)
    .replace("[songId]", freeSong!.id);
  const details: Target = {
    room,
    memberId: target.memberId,
    itemId: reserved.body.data.itemId,
    freeSongId: freeSong!.id,
  };
  const body = row.body?.(details);
  const answer =
    method === "GET"
      ? await person.call(method, path + (row.query?.(details) ?? ""))
      : row.noCommandId
        ? await person.call(method, path, body)
        : await person.command(method, path, body);
  expect(answer.code).toBe(row.expect[caller]);
});
