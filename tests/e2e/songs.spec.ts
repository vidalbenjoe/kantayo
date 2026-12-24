import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { joinAs, openTab, scan, startRoom, test } from "./room";

async function openSongbook(
  newTv: () => Promise<Page>,
  newPhone: () => Promise<Page>,
) {
  const tv = await newTv();
  await startRoom(tv);
  const phone = await newPhone();
  await joinAs(phone, await scan(tv, "Host QR code"), "Ana", "Become the host");
  await openTab(phone, "Songs");
  return phone;
}
const titles = (phone: Page) =>
  phone.locator("li button span.text-lg").allTextContents();

test("finding a song by name, typo, number and filter", async ({
  newTv,
  newPhone,
}) => {
  const phone = await openSongbook(newTv, newPhone);
  const box = phone.getByRole("textbox", { name: "Search songs" });
  await expect.poll(async () => (await titles(phone)).length).toBe(30);
  expect((await new AxeBuilder({ page: phone }).analyze()).violations).toEqual(
    [],
  );

  await box.fill("nino");
  await expect.poll(() => titles(phone)).toEqual(["Niño ng Dagat"]);
  await box.fill("mangoo seson");
  await expect.poll(() => titles(phone)).toEqual(["Mango Season"]);

  // The number on the row finds the same song.
  const row = phone.getByRole("button", { name: /^\d+ ?Mango Season/ });
  const number = (await row.textContent())!.slice(0, 5);
  await box.fill(number);
  await expect.poll(() => titles(phone)).toEqual(["Mango Season"]);
  await row.click();
  const details = phone.getByRole("dialog", { name: "Mango Season" });
  await expect(details.getByText("English")).toBeVisible();
  await expect(details.getByText(number)).toBeVisible();
  expect((await new AxeBuilder({ page: phone }).analyze()).violations).toEqual(
    [],
  );
  await details.getByRole("button", { name: "Close" }).click();

  await phone.getByRole("button", { name: "Clear search" }).click();
  await phone
    .getByRole("combobox", { name: "Genre" })
    .selectOption("Christmas");
  await expect(phone.getByText("Parol sa Bintana")).toBeVisible();
  const christmas = await titles(phone);

  // Going to the other tab and back keeps the search.
  await openTab(phone, "Room");
  await openTab(phone, "Songs");
  await expect.poll(() => titles(phone)).toEqual(christmas);

  await box.fill("zzzzqq");
  await expect(phone.getByText("Wala kaming nahanap.")).toBeVisible();
  await phone.getByRole("button", { name: "Show all songs" }).click();
  await expect.poll(async () => (await titles(phone)).length).toBe(30);
  // To the very end, however many songs somebody has added
  const more = phone.getByRole("button", { name: "Show more songs" });
  for (let shown = 30; await more.isVisible();) {
    await more.click();
    await expect
      .poll(async () => (await titles(phone)).length)
      .toBeGreaterThan(shown);
    shown = (await titles(phone)).length;
  }
  const all = await titles(phone);
  expect(all.length).toBeGreaterThanOrEqual(44);

  // A filter chosen from the end of a long list starts at its first song.
  // (Browsers do this by themselves while typing, but not for filters.)
  await phone.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const songs = phone.locator("li button span.text-lg");
  await expect(songs.last()).toBeInViewport();
  await phone
    .getByRole("combobox", { name: "Language" })
    .selectOption("English");
  await expect(songs.last()).not.toHaveText(all[all.length - 1]!);
  await expect(songs.first()).toBeInViewport();
});

test("a slow answer never replaces a newer one", async ({
  newTv,
  newPhone,
}) => {
  const phone = await openSongbook(newTv, newPhone);
  await phone.route("**/songs?q=ulan", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  const box = phone.getByRole("textbox", { name: "Search songs" });
  const late = phone.waitForResponse("**/songs?q=ulan");
  await box.fill("ulan");
  await phone.waitForTimeout(400);
  await box.fill("parol");
  await late;
  await phone.waitForTimeout(200);
  expect(await titles(phone)).toContain("Parol sa Bintana");
  expect(await titles(phone)).not.toContain("Ulan sa Bubong");
});

test("a failed search explains itself and can be repeated", async ({
  newTv,
  newPhone,
}) => {
  const phone = await openSongbook(newTv, newPhone);
  await expect.poll(async () => (await titles(phone)).length).toBe(30);
  await phone.route("**/songs?q=ulan", (route) => route.abort());
  await phone.getByRole("textbox", { name: "Search songs" }).fill("ulan");
  await expect(phone.getByText("No connection.")).toBeVisible();
  await phone.unroute("**/songs?q=ulan");
  await phone.getByRole("button", { name: "Try again" }).click();
  await expect(phone.getByText("Ulan sa Bubong")).toBeVisible();
});
