import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { joinAs, openTab, scan, startRoom, test } from "./room";

test("a whole evening: start, host, join, manage and end", async ({
  newTv,
  newPhone,
}) => {
  test.setTimeout(90_000);
  const tv = await newTv();
  await startRoom(tv);

  // The host scans the first code. The TV then invites everyone else.
  const host = await newPhone();
  await joinAs(
    host,
    await scan(tv, "Host QR code"),
    "Kuya Jun",
    "Become the host",
  );
  await expect(tv.getByRole("heading")).toHaveText("Sali na!");
  await expect(tv.getByText("Kuya Jun · Host")).toBeVisible();
  await expect(
    host.getByRole("heading", { name: "Host controls" }),
  ).toBeVisible();

  // One guest scans, the other types the PIN from the TV.
  const scanner = await newPhone();
  await joinAs(
    scanner,
    await scan(tv, "Room QR code"),
    "Tita Baby",
    "Join the room",
  );
  const typer = await newPhone();
  await typer.goto("/join");
  const pin = (await tv.locator(".pin").textContent())!;
  await typer.getByLabel("Room PIN").fill(pin);
  await typer.getByLabel("Your name").fill("Niño");
  await typer.getByRole("button", { name: "Join the room" }).click();
  await openTab(typer, "Room");
  await expect(typer.getByRole("heading", { name: "3 singers" })).toBeVisible();
  await expect(tv.getByText("3 people are here")).toBeVisible();
  await expect(
    typer.getByRole("heading", { name: "Host controls" }),
  ).toBeHidden();
  await expect(host.getByTestId("pin")).toHaveText(pin);

  for (const page of [tv, host, typer]) {
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }

  // Everyone keeps their place after a refresh.
  await Promise.all([tv.reload(), scanner.reload()]);
  await openTab(scanner, "Room");
  await expect(tv.locator(".pin")).toHaveText(pin);
  await expect(scanner.getByText("Tita Baby")).toBeVisible();

  // Locking hides the codes and refuses new people.
  await host.getByRole("switch", { name: "Lock the room" }).click();
  await expect(tv.getByText("The room is locked.")).toBeVisible();
  const late = await newPhone();
  await late.goto("/join");
  await late.getByLabel("Room PIN").fill(pin);
  await late.getByLabel("Your name").fill("Late");
  await late.getByRole("button", { name: "Join the room" }).click();
  await expect(late.getByText("The host has locked the room.")).toBeVisible();
  await host.getByRole("switch", { name: "Lock the room" }).click();

  // Removing someone and changing the code shows on the TV too.
  await host.getByRole("button", { name: "Manage Niño" }).click();
  await host
    .getByRole("button", { name: "Remove and change the room code" })
    .click();
  await expect(
    typer.getByText("The host removed you from this room."),
  ).toBeVisible();
  await expect(tv.locator(".pin")).not.toHaveText(pin);
  await expect(tv.getByText("2 people are here")).toBeVisible();

  await scanner.getByRole("button", { name: "Edit" }).click();
  await scanner.getByRole("textbox", { name: "Name" }).fill("Tita B");
  await scanner.getByRole("button", { name: "Save name" }).click();
  await expect(tv.getByText("Tita B", { exact: true })).toBeVisible();

  await host.getByRole("button", { name: "End session" }).click();
  await host.getByRole("button", { name: "End for everyone" }).click();
  for (const page of [host, scanner]) {
    await expect(page.getByText("This session has ended.")).toBeVisible();
  }
  await expect(tv.getByRole("button", { name: "Start karaoke" })).toBeVisible();
});

test("joining explains what went wrong", async ({ page }) => {
  await page.goto("/join");
  const join = page.getByRole("button", { name: "Join the room" });
  await join.click();
  await expect(page.getByText("Please enter your name.")).toBeVisible();
  await page.getByLabel("Your name").fill("Ana");
  await join.click();
  await expect(
    page.getByText("The PIN on the TV has six numbers."),
  ).toBeVisible();

  // An old QR code falls back to the PIN.
  await page.goto(`/join#t=${"A".repeat(50)}`);
  await expect(page.getByLabel("Room PIN")).toBeHidden();
  await join.click();
  await expect(page.getByText("That code does not work.")).toBeVisible();
  await expect(page.getByLabel("Room PIN")).toBeVisible();
});

test("a lost connection is shown, and repairs itself", async ({
  newTv,
  newPhone,
}) => {
  const tv = await newTv();
  await startRoom(tv);
  const guest = await newPhone();
  await joinAs(guest, await scan(tv, "Host QR code"), "Ana", "Become the host");
  await expect(guest.getByText("Connected", { exact: true })).toBeVisible();
  await guest.context().setOffline(true);
  await expect(guest.getByText("Reconnecting…")).toBeVisible({
    timeout: 10_000,
  });
  await expect(guest.getByRole("heading", { name: "1 singer" })).toBeVisible();
  await guest.context().setOffline(false);
  await expect(guest.getByText("Connected", { exact: true })).toBeVisible({
    timeout: 10_000,
  });
});

test("what someone types before the page has loaded is kept", async ({
  page,
}) => {
  // Hold the scripts back, as a slow connection would.
  let release = () => {};
  const loaded = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/*.js*", async (route) => {
    await loaded;
    await route.continue();
  });
  await page.goto("/join", { waitUntil: "commit" });
  await page.getByLabel("Your name").fill("Ana");
  await page.getByLabel("Room PIN").fill("123456");
  release();
  await expect(
    page.getByRole("button", { name: "Join the room" }),
  ).toBeEnabled();
  await expect(page.getByLabel("Your name")).toHaveValue("Ana");
  await expect(page.getByLabel("Room PIN")).toHaveValue(/^123 ?456$/);
});
