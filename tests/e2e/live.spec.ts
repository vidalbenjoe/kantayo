import { expect, type Page } from "@playwright/test";
import { joinAs, scan, startRoom, test } from "./room";

/** Waits until a page is listening, and so no longer depends on asking. */
const isLive = (phone: Page) =>
  expect(phone.getByText("Connected", { exact: true })).toBeVisible();

async function hostAndGuest(
  newTv: () => Promise<Page>,
  newPhone: () => Promise<Page>,
  prepareGuest = async (guest: Page) => void guest,
) {
  const tv = await newTv();
  await startRoom(tv);
  const host = await newPhone();
  await joinAs(host, await scan(tv, "Host QR code"), "Jun", "Become the host");
  await expect(tv.getByRole("heading")).toHaveText("Sali na!");
  const guest = await newPhone();
  await prepareGuest(guest);
  await joinAs(guest, await scan(tv, "Room QR code"), "Ana", "Join the room");
  return { tv, host, guest };
}

test("changes reach the TV and phones within a second", async ({
  newTv,
  newPhone,
}) => {
  const { tv, host, guest } = await hostAndGuest(newTv, newPhone);
  await Promise.all([isLive(host), isLive(guest)]);
  // Let the first checks finish, so that only live messages can explain it.
  await tv.waitForTimeout(1000);
  const asked: string[] = [];
  for (const page of [tv, guest]) {
    page.on("request", (r) => r.url().includes("/api/") && asked.push(r.url()));
  }

  await host.getByRole("switch", { name: "Lock the room" }).click();
  await expect(tv.getByText("The room is locked.")).toBeVisible({
    timeout: 1000,
  });
  await host.getByRole("button", { name: "Manage Ana" }).click();
  await host.getByRole("textbox", { name: "Name" }).fill("Ate Ana");
  await host.getByRole("button", { name: "Save name" }).click();
  for (const page of [tv, guest]) {
    await expect(page.getByText("Ate Ana")).toBeVisible({ timeout: 1000 });
  }
  // Both are sent on a timer. If one had found something missed, the page would
  // also have asked for the room's state, which still fails here.
  const routine = /\/(heartbeat|player\/report)$/;
  expect(asked.filter((url) => !routine.test(url))).toEqual([]);
});

test("where live connections are blocked, everything still works", async ({
  newTv,
  newPhone,
}) => {
  const { host, guest } = await hostAndGuest(newTv, newPhone, async (page) => {
    await page.routeWebSocket(/realtime/, (socket) => socket.close());
  });
  await expect(guest.getByText("Connected, a little slow")).toBeVisible();
  await host.getByRole("button", { name: "Manage Ana" }).click();
  await host.getByRole("textbox", { name: "Name" }).fill("Ate Ana");
  await host.getByRole("button", { name: "Save name" }).click();
  await expect(guest.getByText("Ate Ana")).toBeVisible({ timeout: 7000 });
  await host.getByRole("button", { name: "Manage Ate Ana" }).click();
  await host.getByRole("button", { name: "Remove from the room" }).click();
  await expect(guest.getByText("The host removed you")).toBeVisible({
    timeout: 7000,
  });
});

test("a phone that was away for a minute is right within five seconds", async ({
  newTv,
  newPhone,
}) => {
  test.setTimeout(120_000);
  const { tv, host, guest } = await hostAndGuest(newTv, newPhone);
  await isLive(guest);
  await guest.context().setOffline(true);
  await expect(guest.getByText("Reconnecting…")).toBeVisible();
  await host.getByRole("button", { name: "Room settings" }).click();
  await host.getByRole("textbox", { name: "Room name" }).fill("Pasko sa bahay");
  await host.getByRole("button", { name: "Save settings" }).click();
  await tv.waitForTimeout(60_000);
  await guest.context().setOffline(false);
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText(
    "Pasko sa bahay",
    { timeout: 5000 },
  );
  await isLive(guest);
});

test("the TV gets a new PIN even if the first try fails", async ({
  newTv,
  newPhone,
}) => {
  const { tv, host } = await hostAndGuest(newTv, newPhone);
  const old = (await tv.locator(".pin").textContent())!;
  let failed = 0;
  await tv.route("**/pairing", (route) =>
    failed++ === 0 ? route.abort() : route.continue(),
  );
  await host.getByRole("button", { name: "New code" }).click();
  await expect(host.getByTestId("pin")).not.toHaveText(old);
  const fresh = (await host.getByTestId("pin").textContent())!;
  await expect(tv.locator(".pin")).toHaveText(fresh, { timeout: 5000 });
  expect(failed).toBeGreaterThan(1);
});

test("devices whose sign-in is gone can start again", async ({
  newTv,
  newPhone,
}) => {
  const { tv, guest } = await hostAndGuest(newTv, newPhone);
  for (const device of [tv, guest]) {
    await device.context().clearCookies();
    await device.reload();
  }
  await expect(guest.getByRole("link", { name: "Join a room" })).toBeVisible();
  await tv.getByRole("button", { name: "Start karaoke" }).click();
  await expect(tv.getByRole("heading")).toHaveText("Who is hosting?");
});
