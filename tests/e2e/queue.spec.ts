import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import {
  find,
  joinAs,
  nearTheEnd,
  openTab,
  reserve,
  scan,
  startRoom,
  test,
} from "./room";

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

const waiting = (phone: Page) =>
  phone
    .getByRole("region", { name: /waiting/ })
    .locator("li p.text-lg")
    .allTextContents();

/** Holds the first song, so that the rest of the queue stands still. */
async function holdTheStage(host: Page) {
  await reserve(host, "Kape at Pandesal");
  await openTab(host, "Queue");
  await host.getByRole("button", { name: "Pause" }).click();
  await expect(host.getByText("Paused", { exact: true })).toBeVisible();
  await openTab(host, "Songs");
}

test("reserving, ordering and singing", async ({ newTv, newPhone }) => {
  const { host, guest } = await openQueueRoom(newTv, newPhone);
  await holdTheStage(host);

  await find(host, "Alon at Buhangin");
  await reserve(guest, "Alon at Buhangin");
  await expect(guest.getByText("Next", { exact: true })).toBeVisible();
  // Others see at once that it is taken.
  await expect(host.getByText("In the queue")).toBeVisible();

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
  const nowSinging = guest.getByRole("region", { name: "Now singing" });
  await expect(guest.getByRole("button", { name: "Skip" })).toHaveCount(0);
  await host.getByRole("button", { name: "Skip" }).click();
  await expect(
    host.getByText("Jun is singing “Kape at Pandesal”."),
  ).toBeVisible();
  await host.getByRole("button", { name: "Skip the song" }).click();
  await expect(nowSinging.getByText("Alon at Buhangin")).toBeVisible();
  await nearTheEnd(host);
  await expect(nowSinging.getByText("Bitoon Ko")).toBeVisible();
  await nearTheEnd(host);
  await expect(guest.getByText("Wala pang kanta.")).toBeVisible();
});

test("rules and refusals are clear", async ({ newTv, newPhone }) => {
  const { host, guest } = await openQueueRoom(newTv, newPhone);
  await holdTheStage(host);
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
  await find(host, "Dalan sa Balay");
  await expect(
    host.getByRole("button", { name: "Reserve Dalan sa Balay" }),
  ).toBeVisible();
});

test("a double tap reserves once", async ({ newTv, newPhone }) => {
  const { host, guest } = await openQueueRoom(newTv, newPhone);
  await holdTheStage(host);
  await find(guest, "Alon at Buhangin");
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
  // The TV reaches the server, but no video ever arrives.
  await tv.route("**/storage/**", (route) => route.abort());
  for (const title of [
    "Alon at Buhangin",
    "Bangka sa Ilog",
    "Bitoon Ko",
    "Dalan sa Balay",
  ]) {
    // One by one, because the queue keeps the order in which requests arrive.
    // The songs fail too fast to wait for a change on the screen.
    const answered = host.waitForResponse(
      (answer) =>
        answer.url().endsWith("/queue") && answer.request().method() === "POST",
    );
    await reserve(host, title);
    await answered;
  }
  for (const phone of [host, guest]) await openTab(phone, "Queue");
  await expect(guest.getByText("The host can then try again.")).toBeVisible();
  await expect(
    guest.getByText("“Bitoon Ko” could not be played."),
  ).toBeVisible();
  await expect.poll(() => waiting(guest)).toEqual(["Dalan sa Balay"]);
  await expect(tv.getByRole("heading")).toHaveText("Teka muna…");

  await tv.unroute("**/storage/**");
  await host.getByRole("button", { name: "Try again" }).click();
  await expect(guest.getByText("Playing", { exact: true })).toBeVisible();
  await expect(guest.getByText("could not be played")).toHaveCount(0);
});
