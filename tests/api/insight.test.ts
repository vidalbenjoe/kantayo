import { beforeAll, describe, expect, test } from "vitest";
import type {
  HistoryPage,
  OpenRooms,
  Report,
  Settings,
  UsageRow,
} from "@/shared/contracts/admin";
import type { AdvanceResult } from "@/shared/contracts/queue";
import { today } from "@/features/admin/domain/report";
import { addGuest, openRoom, Person, someSongs } from "./client";

let admin: Person;
let editor: Person;
beforeAll(async () => {
  [admin, editor] = await Promise.all([
    Person.admin("admin"),
    Person.admin("editor"),
  ]);
}, 30_000);

const days = `from=${today()}&to=${today()}`;
const report = async () =>
  (await editor.call<Report>("GET", `/admin/reports/songs?${days}`)).body.data;

test("a song that was sung is counted everywhere, without the singer", async () => {
  const room = await openRoom();
  const guest = await addGuest(room, "Tita Lihim");
  const [song] = await someSongs(1);
  await guest.command("POST", `${room.path}/queue`, { songId: song!.id });
  const advance = async (reason: string, expected: string | null) =>
    (
      await room.tv.command<AdvanceResult>(
        "POST",
        `${room.path}/playback/advance`,
        {
          reason,
          expectedPlaybackId: expected,
          leaseId: room.leaseId,
          ...(reason === "completed" ? { playedMs: 24_000 } : {}),
        },
      )
    ).body.data.playbackId;
  const before = await report();
  const playing = await advance("start", null);
  await advance("completed", playing);

  const after = await report();
  // Other tests may sing at the same time, so at least this one.
  expect(after.totals.completed).toBeGreaterThan(before.totals.completed);
  const sum = after.days.reduce((all, { started }) => all + started, 0);
  expect(sum).toBe(after.totals.started);

  const usage = await editor.call<{ rows: UsageRow[] }>(
    "GET",
    `/admin/reports/usage?${days}`,
  );
  expect(
    usage.body.data.rows.find(({ number }) => number === song!.number),
  ).toMatchObject({ licensor: "StrataLabs Technologies" });
  const history = await editor.call<HistoryPage>(
    "GET",
    `/admin/reports/history?${days}`,
  );
  expect(history.body.data.songs.length).toBeGreaterThan(0);
  const everything = JSON.stringify([after, usage.body, history.body]);
  expect(everything).not.toContain("Tita Lihim");
});

test("the history can be paged, and strange periods are refused", async () => {
  const seen = new Set<string>();
  let cursor: string | null = "";
  for (let page = 0; page < 3 && cursor !== null; page++) {
    const answer: { body: { data: HistoryPage } } = await editor.call(
      "GET",
      `/admin/reports/history?${days}${cursor ? `&cursor=${cursor}` : ""}`,
    );
    for (const { id } of answer.body.data.songs) {
      expect(seen.has(id)).toBe(false);
      seen.add(id);
    }
    cursor = answer.body.data.nextCursor;
  }
  for (const wrong of [
    "from=2026-01-02&to=2026-01-01",
    "from=2020-01-01&to=2026-01-01",
    "from=yesterday&to=2026-01-01",
    `${days}&cursor=abc`,
  ]) {
    const answer = await editor.call("GET", `/admin/reports/history?${wrong}`);
    expect(answer.code, wrong).toBe("INVALID_INPUT");
  }
});

describe("rooms", () => {
  test("an open room is listed without names or PIN, and can be ended", async () => {
    const room = await openRoom();
    const guest = await addGuest(room, "Tito Lihim");
    const list = async () =>
      (await editor.call<OpenRooms>("GET", "/admin/rooms")).body.data;
    const all = await list();
    const mine = all.rooms.find(({ id }) => id === room.sessionId)!;
    expect(mine).toMatchObject({ people: 1, waiting: 0, playing: null });
    const text = JSON.stringify(all);
    for (const secret of ["Tito Lihim", "Pasko", room.pin, room.roomToken]) {
      expect(text).not.toContain(secret);
    }

    const end = (person: Person) =>
      person.call("POST", `/admin/rooms/${room.sessionId}/end`, {});
    expect((await end(editor)).code).toBe("FULL_ADMIN_ONLY");
    const twice = await Promise.all([end(admin), end(admin)]);
    expect(twice.map(({ code }) => code)).toEqual(["OK", "OK"]);
    const late = await guest.call(
      "GET",
      `/sessions/${room.sessionId}/snapshot?as=person`,
    );
    expect(late.code).toBe("SESSION_ENDED");
    expect((await list()).rooms.some(({ id }) => id === room.sessionId)).toBe(
      false,
    );
  });
});

test("settings: editors look, admins change, nonsense is refused", async () => {
  const read = async () =>
    (await editor.call<Settings>("GET", "/admin/settings")).body.data;
  const change = (person: Person, body: object) =>
    person.call<Settings>("PATCH", "/admin/settings", body);
  const before = await read();
  expect((await change(editor, { songsPerGuest: 5 })).code).toBe(
    "FULL_ADMIN_ONLY",
  );
  for (const wrong of [
    { songsPerGuest: 0 },
    { songsPerGuest: "3" },
    { lastCleanUp: null },
    { youtube_enabled: true },
  ]) {
    expect((await change(admin, wrong)).code).toBe("INVALID_INPUT");
  }
  expect(await read()).toEqual(before);
  // Saves what is there already, as other tests share these settings.
  const same = await change(admin, { songsPerGuest: before.songsPerGuest });
  expect(same.body.data).toEqual(before);
});
