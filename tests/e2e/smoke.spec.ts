import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const path of [
  "/",
  "/terms",
  "/privacy",
  "/content-policy",
  "/dev/components",
]) {
  test(`${path} loads cleanly and is accessible`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}

test("buttons and fields are large enough to touch", async ({ page }) => {
  await page.goto("/dev/components");
  for (const control of await page.locator("button, input").all()) {
    const box = await control.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(48);
    expect(box?.width).toBeGreaterThanOrEqual(48);
  }
});

test("the sheet opens, is accessible and closes", async ({ page }) => {
  await page.goto("/dev/components");
  await page.getByRole("button", { name: "Open room settings" }).click();
  const sheet = page.getByRole("dialog", { name: "Room settings" });
  await expect(sheet).toBeInViewport({ ratio: 1 });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toBeHidden();
});

test("the page for old browsers works without scripts", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/unsupported.html");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "This browser is too old for Kantayo",
  );
  await context.close();
});

test("a browser without cascade layers is sent to that page", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, "CSSLayerBlockRule");
  });
  await page.goto("/");
  await expect(page).toHaveURL(/unsupported\.html$/);
});

test("the front page leads to the TV, to joining and to the policies", async ({
  page,
}) => {
  for (const width of [320, 768, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    for (const name of ["Start karaoke", "Join a room"]) {
      const link = page.getByRole("link", { name });
      await expect(link).toBeInViewport({ ratio: 1 });
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, `${width} px`).toBeLessThanOrEqual(0);
  }
  await page.getByRole("link", { name: "Join a room" }).click();
  await expect(page).toHaveURL(/\/join$/);
  await page.goto("/");
  await page.getByRole("link", { name: "Songs and content" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Songs and content",
  );
  await page.goto("/");
  await page.getByRole("link", { name: "Start karaoke" }).click();
  await expect(
    page.getByRole("button", { name: "Start karaoke" }),
  ).toBeVisible();
});

test("a wrong address leads back to joining", async ({ page }) => {
  const answer = await page.goto("/no-such-page");
  expect(answer!.status()).toBe(404);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("link", { name: "Join a room" }).click();
  await expect(page).toHaveURL(/\/join$/);
});
