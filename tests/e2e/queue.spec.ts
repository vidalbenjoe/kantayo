import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { joinAs, openTab, scan, startRoom, test } from "./room";

async function openQueueRoom(
  newTv: () => Promise<Page>,
  newPhone: () => Promise<Page>,
) {
  const tv = await newTv();
  await startRoom(tv);
  const host = await newPhone();
  await joinAs(host, await scan(tv, "Host QR code"), "Jun", "Become the host");
  await expect(tv.getByRole("heading")).toHaveText("Sali na!");
  const guest = await newPhone();
  await joinAs(guest, await scan(tv, "Room QR code"), "Ana", "Join the room");
  for (const phone of [host, guest]) await openTab(phone, "Songs");
  return { tv, host, guest };
}

const reserve = (phone: Page, title: string) =>
  phone.getByRole("button", { name: `Reserve ${title}` }).click();
const waiting = (phone: Page) =>
  phone
    .getByRole("region", { name: /waiting/ })
    .locator("li p.text-lg")
    .allTextContents();

/** What the TV's player will report from Phase 6 on. */
const report = (tv: Page, reason: string) =>
  tv.evaluate(async (why) => {
    const path = `/api/v1/sessions/${localStorage.getItem("kantayo.tv.session")}`;
    const now = await (await fetch(`${path}/snapshot?as=display`)).json();
    const answer = await fetch(`${path}/playback/advance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        commandId: crypto.randomUUID(),
        reason: why,
        expectedPlaybackId: now.data.playback.playbackId,
      }),
    });
    if (!answer.ok) throw new Error(await answer.text());
  }, reason);

test("reserving, ordering and singing", async ({ newTv, newPhone }) => {
  const { tv, host, guest } = await openQueueRoom(newTv, newPhone);

  await reserve(guest, "Alon at Buhangin");
  await expect(guest.getByText("Next", { exact: true })).toBeVisible();
  // Others see at once that it is taken, and the TV shows what comes.
  await expect(host.getByText("In the queue")).toBeVisible();
  await expect(tv.getByText("Alon at Buhangin · Ana")).toBeVisible();

  await reserve(guest, "Bangka sa Ilog");
  await expect(guest.getByText("2nd in line")).toBeVisible();
  await reserve(host, "Bitoon Ko");
  await openTab(host, "Queue");
  await openTab(guest, "Queue");
  await expect
    .poll(() => waiting(guest))
    .toEqual(["Alon at Buhangin", "Bangka sa Ilog", "Bitoon Ko"]);
  await expect(guest.getByText("You have 2 of 3")).toBeVisible();
  await expect(guest.getByRole("button", { name: /Manage/ })).toHaveCount(0);
  await expect(
    guest.getByRole("button", { name: "Remove Bitoon Ko" }),
  ).toHaveCount(0);
  for (const phone of [host, guest]) {
    expect(
      (await new AxeBuilder({ page: phone }).analyze()).violations,
    ).toEqual([]);
  }

  // The host puts a song first, and moves another down.
  await host.getByRole("button", { name: "Manage Bitoon Ko" }).click();
  await host.getByRole("button", { name: "Play next" }).click();
  await expect
    .poll(() => waiting(guest))
    .toEqual(["Bitoon Ko", "Alon at Buhangin", "Bangka sa Ilog"]);
  await host.getByRole("button", { name: "Manage Bitoon Ko" }).click();
  await host.getByRole("button", { name: "Move down" }).click();
  await expect
    .poll(() => waiting(guest))
    .toEqual(["Alon at Buhangin", "Bitoon Ko", "Bangka sa Ilog"]);
  await host.getByRole("button", { name: "Close" }).click();

  await guest.getByRole("button", { name: "Remove Bangka sa Ilog" }).click();
  await expect
    .poll(() => waiting(host))
    .toEqual(["Alon at Buhangin", "Bitoon Ko"]);

  // Singing, and a skip that needs confirming.
  await report(tv, "start");
  await expect(
    guest.getByRole("heading", { name: "Now singing" }),
  ).toBeVisible();
  await expect(guest.getByRole("button", { name: "Skip" })).toHaveCount(0);
  await host.getByRole("button", { name: "Skip" }).click();
  await expect(
    host.getByText("Ana is singing “Alon at Buhangin”."),
  ).toBeVisible();
  await host.getByRole("button", { name: "Skip the song" }).click();
  await expect(
    guest.getByRole("region", { name: "Now singing" }).getByText("Bitoon Ko"),
  ).toBeVisible();
  await report(tv, "completed");
  await expect(guest.getByText("Wala pang kanta.")).toBeVisible();
});

test("rules and refusals are clear", async ({ newTv, newPhone }) => {
  const { host, guest } = await openQueueRoom(newTv, newPhone);
  for (const title of ["Alon at Buhangin", "Bangka sa Ilog", "Bitoon Ko"])
    await reserve(guest, title);
  await expect(guest.getByText("3rd in line")).toBeVisible();
  await reserve(guest, "Dalan sa Balay");
  await expect(
    guest.getByText("You have the most songs you can have waiting."),
  ).toBeInViewport();
  await guest.getByRole("button", { name: "OK", exact: true }).click();

  await openTab(host, "Room");
  await host.getByRole("switch", { name: "Lock reservations" }).click();
  await expect(guest.getByText("Paused").first()).toBeVisible();
  await expect(guest.getByRole("button", { name: /^Reserve/ })).toHaveCount(0);
  await openTab(host, "Songs");
  await expect(
    host.getByRole("button", { name: "Reserve Dalan sa Balay" }),
  ).toBeVisible();
});

test("a double tap reserves once", async ({ newTv, newPhone }) => {
  const { guest } = await openQueueRoom(newTv, newPhone);
  await guest
    .getByRole("button", { name: "Reserve Alon at Buhangin" })
    .dblclick({ force: true });
  await openTab(guest, "Queue");
  await expect.poll(() => waiting(guest)).toEqual(["Alon at Buhangin"]);
});

test("when songs keep failing, the host decides", async ({
  newTv,
  newPhone,
}) => {
  const { tv, host, guest } = await openQueueRoom(newTv, newPhone);
  for (const title of [
    "Alon at Buhangin",
    "Bangka sa Ilog",
    "Bitoon Ko",
    "Dalan sa Balay",
  ])
    await reserve(host, title);
  await expect(host.getByText("4th in line")).toBeVisible();
  for (const phone of [host, guest]) await openTab(phone, "Queue");
  for (const reason of ["start", "failed", "failed"]) await report(tv, reason);
  await expect(
    guest.getByText("“Bangka sa Ilog” could not be played."),
  ).toBeVisible();
  await report(tv, "failed");
  await expect(guest.getByText("The host can then try again.")).toBeVisible();
  await expect.poll(() => waiting(guest)).toEqual(["Dalan sa Balay"]);
  await host.getByRole("button", { name: "Try again" }).click();
  await expect(
    guest
      .getByRole("region", { name: "Now singing" })
      .getByText("Dalan sa Balay"),
  ).toBeVisible();
  await expect(guest.getByText("could not be played")).toHaveCount(0);
});
