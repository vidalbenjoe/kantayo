import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { find, joinAs, openTab, reserve, scan, startRoom, test } from "./room";

const accessible = async (page: Page) =>
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

async function openRoom(
  newTv: () => Promise<Page>,
  newPhone: () => Promise<Page>,
) {
  const tv = await newTv();
  await startRoom(tv);
  const host = await newPhone();
  await joinAs(host, await scan(tv, "Host QR code"), "Jun", "Become the host");
  return { tv, host };
}
async function skip(host: Page) {
  await openTab(host, "Queue");
  await host.getByRole("button", { name: "Skip", exact: true }).click();
  await host.getByRole("button", { name: "Skip the song" }).click();
  await expect(
    host.getByRole("dialog", { name: "Skip this song?" }),
  ).toBeHidden();
}

test("songs can be saved, and what was sung is remembered", async ({
  newTv,
  newPhone,
}) => {
  const { host } = await openRoom(newTv, newPhone);
  await openTab(host, "Mine");
  await expect(host.getByText("Nothing saved yet.")).toBeVisible();
  await accessible(host);
  await host.getByRole("button", { name: "Find a song" }).click();

  await find(host, "Bitoon Ko");
  await host.getByRole("button", { name: /^\d+ ?Bitoon Ko/ }).click();
  const save = host.getByRole("button", { name: "Save to favourites" });
  await save.click();
  await expect(
    host.getByRole("button", { name: "Saved to favourites" }),
  ).toHaveAttribute("aria-pressed", "true");
  await host.getByRole("button", { name: "Close" }).click();
  await reserve(host, "Alon at Buhangin");
  await skip(host);

  // Also after a refresh: the server keeps them for this phone.
  await host.reload();
  await openTab(host, "Mine");
  const favorites = host.getByRole("region", { name: "Favourites" });
  const recent = host.getByRole("region", { name: "Recently sung" });
  await expect(favorites.getByText("Bitoon Ko")).toBeVisible();
  await expect(recent.getByText("Alon at Buhangin")).toBeVisible();
  await accessible(host);

  await favorites.getByRole("button", { name: "Reserve Bitoon Ko" }).click();
  await expect(
    host.getByRole("region", { name: "Your songs" }).getByText("Bitoon Ko"),
  ).toBeVisible();
  await favorites
    .getByRole("button", { name: /Bitoon Ko/ })
    .first()
    .click();
  await host.getByRole("button", { name: "Saved to favourites" }).click();
  await host.getByRole("button", { name: "Close" }).click();
  // It stays within reach until the tab is left.
  await expect(favorites.getByText("Bitoon Ko")).toBeVisible();
  await openTab(host, "Songs");
  await openTab(host, "Mine");
  await expect(favorites.getByText("Nothing saved yet.")).toBeVisible();
});

test("a singer is called, whatever they are looking at", async ({
  newTv,
  newPhone,
}) => {
  const { tv, host } = await openRoom(newTv, newPhone);
  await tv.getByRole("heading", { name: "Sali na!" }).waitFor();
  const guest = await newPhone();
  await joinAs(guest, await scan(tv, "Room QR code"), "Ana", "Join the room");
  const notice = guest.getByRole("status", { name: "Your turn" });
  await openTab(host, "Songs");
  await reserve(host, "Alon at Buhangin");
  await expect(
    host.getByRole("status", { name: "Your turn" }).getByText("Ikaw na!"),
  ).toBeVisible();
  await openTab(guest, "Songs");
  await reserve(guest, "Bitoon Ko");
  await expect(notice.getByText("You are next.")).toBeVisible();
  await expect(guest).toHaveTitle("You are next");
  await accessible(guest);
  await notice.getByRole("button", { name: "OK" }).click();
  await expect(notice).toBeEmpty();

  // Being next was put away. The turn itself is announced again.
  await skip(host);
  await expect(notice.getByText("Ikaw na! Your turn.")).toBeVisible();
  await expect(guest).toHaveTitle("Your turn!");
  await skip(host);
  await expect(notice).toBeEmpty();
  await expect(guest).toHaveTitle(/Room/);
});

test("a host invites someone from their own phone", async ({
  newTv,
  newPhone,
}) => {
  const { host } = await openRoom(newTv, newPhone);
  await host.getByRole("button", { name: "Invite people" }).click();
  const sheet = host.getByRole("dialog", { name: "Invite people" });
  await expect(sheet).toBeInViewport({ ratio: 1 });
  await accessible(host);
  const guest = await newPhone();
  await joinAs(guest, await scan(host, "Room QR code"), "Ana", "Join the room");
  await expect(guest.getByRole("heading", { name: "2 singers" })).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();
  // Nobody can be invited into a locked room.
  await host.getByRole("switch", { name: "Lock the room" }).click();
  await expect(
    host.getByRole("button", { name: "Invite people" }),
  ).toBeHidden();
});

test("empty and offline states say what to do", async ({ newTv, newPhone }) => {
  const { host } = await openRoom(newTv, newPhone);
  await openTab(host, "Queue");
  await expect(host.getByText(/Wala pang kanta/)).toBeVisible();
  await host.getByRole("button", { name: "Find a song" }).click();
  await expect(
    host.getByRole("textbox", { name: "Search songs" }),
  ).toBeVisible();
  await host.context().setOffline(true);
  await expect(host.getByText(/You can look around/)).toBeVisible();
  await accessible(host);
  await host.context().setOffline(false);
  await expect(host.getByText(/You can look around/)).toBeHidden();
});
