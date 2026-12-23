import { expect } from "@playwright/test";
import { startRoom, test } from "./room";

test("the TV works with only arrow keys, Enter and Back", async ({ newTv }) => {
  const tv = await newTv();
  await tv.goto("/tv");
  await expect(tv.getByRole("button", { name: "Start karaoke" })).toBeFocused();
  await tv.keyboard.press("Enter");
  await expect(
    tv.getByRole("button", { name: "Control from this screen" }),
  ).toBeFocused();
  await tv.keyboard.press("Enter");
  await expect(tv.getByRole("button", { name: "Menu" })).toBeFocused();
  await tv.keyboard.press("Enter");
  const focused = tv.locator(":focus");
  const labels = [];
  // Two columns: right and back on every row, then down.
  for (let row = 0; row < 3; row++) {
    labels.push(await focused.textContent());
    await tv.keyboard.press("ArrowRight");
    labels.push(await focused.textContent());
    await tv.keyboard.press("ArrowLeft");
    await tv.keyboard.press("ArrowDown");
  }
  labels.push(await focused.textContent());
  expect(labels).toEqual([
    "Back to the room",
    "Connect a host's phone",
    "Change the room code",
    "Lock the room",
    "Full screen",
    "Lyrics settings",
    "End the session",
  ]);

  await tv.keyboard.press("Enter");
  await expect(tv.getByRole("heading")).toHaveText("End the session?");
  await tv.keyboard.press("Escape");
  await expect(tv.getByRole("heading")).toHaveText("Menu");
  await tv.keyboard.press("Escape");
  await expect(tv.getByRole("heading")).toHaveText("Sali na!");
});

test("a new host can be connected from the menu", async ({ newTv }) => {
  const tv = await newTv();
  await startRoom(tv);
  await tv.getByRole("button", { name: "Control from this screen" }).click();
  await tv.getByRole("button", { name: "Menu" }).click();
  await tv.getByRole("button", { name: "Connect a host's phone" }).click();
  await expect(tv.getByRole("img", { name: "Host QR code" })).toBeVisible();
});

test("text and buttons stay inside the screen at every TV size", async ({
  newTv,
}) => {
  for (const [width, height] of [
    [1280, 720],
    [1920, 1080],
    [2560, 1246],
  ] as const) {
    const tv = await newTv();
    await tv.setViewportSize({ width, height });
    await startRoom(tv);
    for (const next of [
      "Control from this screen",
      "Menu",
      "End the session",
    ]) {
      for (const item of await tv
        .locator("h1, p:not(:empty), button, svg")
        .all()) {
        await expect(item).toBeInViewport({ ratio: 0.99 });
      }
      await tv.getByRole("button", { name: next }).click();
    }
  }
});
