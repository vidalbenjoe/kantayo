import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("everything is reachable with a remote", async ({ page }) => {
  await page.goto("/dev/tv");
  const button = (name: string) => page.getByRole("button", { name });

  await expect(button("Start karaoke")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(button("Room code")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(button("Settings")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(button("Volume")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Volume was pressed.");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("status")).toHaveText("Back was pressed.");
});

test("text meets the TV sizes and the page is accessible", async ({ page }) => {
  await page.goto("/dev/tv");
  const size = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((element) => parseFloat(getComputedStyle(element).fontSize));

  expect(await size("button")).toBeGreaterThanOrEqual(32);
  expect(await size("h1")).toBeGreaterThanOrEqual(56);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
