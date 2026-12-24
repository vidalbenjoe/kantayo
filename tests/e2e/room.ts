import { randomInt } from "node:crypto";
import {
  chromium,
  expect,
  test as base,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import jsQR from "jsqr";
import { PNG } from "pngjs";

type Options = Parameters<Browser["newContext"]>[0];
type Devices = {
  /** A phone of the kind this project tests, with its own identity. */
  newPhone: () => Promise<Page>;
  /** A TV. Always Chromium, as no TV uses the iPhone's engine. */
  newTv: () => Promise<Page>;
};

/** Every device is closed after its test, so none slows down the next one. */
export const test = base.extend<Devices, { tvBrowser: Browser }>({
  tvBrowser: [
    async ({}, provide) => {
      const browser = await chromium.launch();
      await provide(browser);
      await browser.close();
    },
    { scope: "worker" },
  ],
  newPhone: async ({ browser }, provide, info) => {
    const { newDevice, closeAll } = devices(browser, info.project.use);
    await provide(newDevice);
    await closeAll();
  },
  newTv: async ({ tvBrowser, baseURL }, provide) => {
    const { newDevice, closeAll } = devices(tvBrowser, {
      baseURL,
      viewport: { width: 1920, height: 1080 },
    });
    await provide(newDevice);
    await closeAll();
  },
});

function devices(browser: Browser, options: Options) {
  const contexts: BrowserContext[] = [];
  return {
    newDevice: async () => {
      const context = await browser.newContext({
        ...options,
        extraHTTPHeaders: { "x-forwarded-for": randomIp() },
      });
      contexts.push(context);
      return context.newPage();
    },
    closeAll: () => Promise.all(contexts.map((context) => context.close())),
  };
}

const randomIp = () =>
  `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;

/** A room opens on its songs. People and controls are on the other tab. */
export const openTab = (
  page: Page,
  name: "Songs" | "Queue" | "Mine" | "Room",
) => page.getByRole("tab", { name }).click();

/** Reads the code from the picture on screen, as a phone camera would. */
export async function scan(tv: Page, label: string) {
  const picture = PNG.sync.read(
    await tv.getByRole("img", { name: label }).screenshot(),
  );
  const found = jsQR(
    new Uint8ClampedArray(picture.data),
    picture.width,
    picture.height,
  );
  if (!found) throw new Error(`${label} could not be scanned`);
  return found.data;
}

export async function startRoom(tv: Page) {
  await tv.goto("/tv");
  await tv.getByRole("button", { name: "Start karaoke" }).click();
  await expect(tv.getByRole("heading")).toHaveText("Who is hosting?");
}

export async function joinAs(
  page: Page,
  url: string,
  name: string,
  submit: string,
) {
  await page.goto(url);
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: submit }).click();
  await expect(page).toHaveURL(/\/room\//);
  await openTab(page, "Room");
}

/** Searches first, as the songbook may hold many more songs than the samples. */
export async function find(phone: Page, title: string) {
  const box = phone.getByRole("textbox", { name: "Search songs" });
  if ((await box.inputValue()) === title) return;
  // Until the results are there, a press could land on a row that moves away.
  const found = phone.waitForResponse(
    (answer) => new URL(answer.url()).searchParams.get("q") === title,
  );
  await box.fill(title);
  await found;
  await expect(
    phone.getByRole("region", { name: "Songbook" }).locator("ul").first(),
  ).toHaveAttribute("aria-busy", "false");
}

export async function reserve(phone: Page, title: string) {
  await find(phone, title);
  await phone.getByRole("button", { name: `Reserve ${title}` }).click();
}

/** Jumps close to the end of a sample video, so that tests need not hear it all. */
export const nearTheEnd = (host: Page) => seek(host, 23_000);

export async function seek(host: Page, positionMs: number) {
  const answer = await host.evaluate(async (positionMs) => {
    const path = `/api/v1/sessions/${location.pathname.split("/").pop()}`;
    const { data } = await (await fetch(`${path}/snapshot`)).json();
    const response = await fetch(`${path}/playback/control`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        commandId: crypto.randomUUID(),
        action: "seek",
        playbackId: data.playback.playbackId,
        positionMs,
      }),
    });
    return response.ok;
  }, positionMs);
  expect(answer).toBe(true);
}

/** The video that really plays on the TV. */
export const video = (tv: Page) =>
  tv.evaluate(() => {
    const element = document.querySelector("video");
    return element
      ? {
          playing: !element.paused && !element.ended && element.readyState > 2,
          at: element.currentTime,
          volume: element.volume,
          muted: element.muted,
        }
      : null;
  });
