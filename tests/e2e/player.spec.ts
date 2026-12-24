import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";
import {
  joinAs,
  nearTheEnd,
  openTab,
  reserve,
  scan,
  startRoom,
  test,
  video,
} from "./room";

/** A TV and a host's phone. Filipino sample songs are WebM, which test browsers play. */
async function openStage(
  newTv: () => Promise<Page>,
  newPhone: () => Promise<Page>,
) {
  const tv = await newTv();
  await startRoom(tv);
  const host = await newPhone();
  await joinAs(host, await scan(tv, "Host QR code"), "Jun", "Become the host");
  await openTab(host, "Songs");
  return { tv, host };
}
const isPlaying = (tv: Page) =>
  expect.poll(async () => (await video(tv))?.playing).toBe(true);
const card = (tv: Page) => tv.locator(".card");
const press = (tv: Page, key: string) => tv.keyboard.press(key);

const songs = [
  "Alon at Buhangin",
  "Bangka sa Ilog",
  "Bitoon Ko",
  "Dalan sa Balay",
  "Gugma sa Pantalan",
  "Hanggang sa Huling Tren",
  "Huling Biyahe Pa-Norte",
  "Isang Tawag Lang",
  "Kape at Pandesal",
  "Kwarto Bente",
];

test("ten songs play one after another without any help", async ({
  newTv,
  newPhone,
}) => {
  test.setTimeout(180_000);
  const { tv, host } = await openStage(newTv, newPhone);
  for (const title of songs) {
    await reserve(host, title);
    // The queue keeps the order in which requests arrive, so send one by one.
    await expect(
      host.getByRole("button", { name: `Reserve ${title}` }),
    ).toBeHidden();
  }
  await openTab(host, "Queue");
  const heard: string[] = [];
  for (const title of songs) {
    await expect(
      host.getByRole("region", { name: "Now singing" }).getByText(title),
    ).toBeVisible();
    await expect(host.getByText("Playing", { exact: true })).toBeVisible();
    await isPlaying(tv);
    heard.push((await tv.locator(".now-title").textContent())!);
    await nearTheEnd(host);
    await expect(
      host.getByRole("region", { name: "Now singing" }).getByText(title),
    ).toBeHidden();
  }
  expect(heard).toEqual(songs);
  await expect(tv.getByRole("heading")).toHaveText("Sali na!");
});

test("the card tells who sings, what comes after and how to join", async ({
  newTv,
  newPhone,
}) => {
  const { tv, host } = await openStage(newTv, newPhone);
  await reserve(host, songs[0]!);
  await reserve(host, songs[1]!);
  await expect(card(tv).getByRole("heading")).toHaveText("Jun");
  await expect(card(tv).getByText("Alon at Buhangin")).toBeVisible();
  await expect(card(tv).getByText("Bangka sa Ilog · Jun")).toBeVisible();
  expect(await scan(tv, "Room QR code")).toContain("/join#t=");
  await isPlaying(tv);
  await expect(card(tv)).toBeHidden();
  // The song's name fades, but late guests can always see how to join.
  await expect(tv.locator(".bar .now")).toHaveCSS("opacity", "1");
  await expect(tv.locator(".pin-chip")).toHaveText(/\/join · \d{3} \d{3}/);
  await expect(tv.locator(".bar .now")).toHaveCSS("opacity", "0", {
    timeout: 12_000,
  });
  await nearTheEnd(host);
  await expect(tv.getByText("Next: Jun · Bangka sa Ilog")).toBeVisible();
});

test("the phone controls the real video within a second", async ({
  newTv,
  newPhone,
}) => {
  const { tv, host } = await openStage(newTv, newPhone);
  await reserve(host, songs[0]!);
  await openTab(host, "Queue");
  await isPlaying(tv);
  const soon = { timeout: 1000 };

  await host.getByRole("button", { name: "Pause" }).click();
  await expect.poll(async () => (await video(tv))!.playing, soon).toBe(false);
  await expect(host.getByText("Paused", { exact: true })).toBeVisible();
  const { at } = (await video(tv))!;
  await host.getByRole("button", { name: "Play" }).click();
  await expect.poll(async () => (await video(tv))!.at > at, soon).toBe(true);

  await host.getByRole("slider", { name: "Volume" }).fill("30");
  await expect
    .poll(async () => (await video(tv))!.volume, { timeout: 1500 })
    .toBeCloseTo(0.3);
  await expect(tv.getByText("Volume 30%")).toBeVisible();
  await host.getByRole("button", { name: "Mute" }).click();
  await expect.poll(async () => (await video(tv))!.muted, soon).toBe(true);
  await host.getByRole("button", { name: "Unmute" }).click();
  await expect.poll(async () => (await video(tv))!.muted, soon).toBe(false);

  await tv.waitForTimeout(2000);
  const before = (await video(tv))!.at;
  await host.getByRole("button", { name: "Restart" }).click();
  await expect
    .poll(async () => (await video(tv))!.at < before - 1, soon)
    .toBe(true);
  expect((await new AxeBuilder({ page: host }).analyze()).violations).toEqual(
    [],
  );
});

test("the TV's own remote: show, use and hide the controls", async ({
  newTv,
  newPhone,
}) => {
  const { tv, host } = await openStage(newTv, newPhone);
  await reserve(host, songs[0]!);
  await isPlaying(tv);
  const controls = tv.locator(".controls");
  await expect(controls).toBeHidden();

  // The first press only shows the controls. It must not pause the singer.
  await press(tv, "Enter");
  await expect(tv.getByRole("button", { name: "Pause" })).toBeFocused();
  expect((await video(tv))!.playing).toBe(true);
  await press(tv, "Escape");
  await expect(controls).toBeHidden();
  await press(tv, "ArrowDown");
  await press(tv, "Enter");
  await expect.poll(async () => (await video(tv))!.playing).toBe(false);
  await expect(tv.getByText("Paused", { exact: true })).toBeVisible();
  await expect(tv.getByRole("button", { name: "Play" })).toBeFocused();
  await press(tv, "ArrowRight");
  await expect(tv.getByRole("button", { name: "Restart" })).toBeFocused();
  await press(tv, "MediaPlayPause");
  await isPlaying(tv);
  await expect(controls).toBeHidden({ timeout: 10_000 });

  await press(tv, "Enter");
  await tv.getByRole("button", { name: "Menu" }).click();
  await expect(tv.getByRole("heading")).toHaveText("Menu");
  expect((await video(tv))!.playing).toBe(true);
  await tv.getByRole("button", { name: "Back to the song" }).click();
  await press(tv, "Enter");
  await tv.getByRole("button", { name: "Skip" }).click();
  await expect(tv.getByRole("heading")).toHaveText("Sali na!");
});

test("after a refresh the song goes on where it was", async ({
  newTv,
  newPhone,
}) => {
  const { tv, host } = await openStage(newTv, newPhone);
  await reserve(host, songs[0]!);
  await isPlaying(tv);
  await expect.poll(async () => (await video(tv))!.at).toBeGreaterThan(4);
  const { at } = (await video(tv))!;
  await tv.reload();
  await isPlaying(tv);
  const after = (await video(tv))!.at;
  // The database in Docker has its own clock, which can be a second off.
  expect(after).toBeGreaterThan(at - 2);
  expect(after).toBeLessThan(at + 8);
  await expect(card(tv)).toBeHidden();
});

test("a second tab asks before it plays, and the first one then stops", async ({
  newTv,
  newPhone,
}) => {
  const { tv, host } = await openStage(newTv, newPhone);
  await reserve(host, songs[0]!);
  await isPlaying(tv);
  const second = await tv.context().newPage();
  await second.goto("/tv");
  await expect(second.getByRole("heading")).toHaveText(
    "Playing on another screen",
  );
  expect((await video(tv))!.playing).toBe(true);
  await second.getByRole("button", { name: "Play here instead" }).click();
  await isPlaying(second);
  await expect(tv.getByRole("heading")).toHaveText("Playing on another screen");
  expect(await video(tv)).toBeNull();
});

test("a broken file does not stop the party", async ({ newTv, newPhone }) => {
  const { tv, host } = await openStage(newTv, newPhone);
  // The sample songs share three files. This one cannot be loaded.
  await tv.route("**/b.webm*", (route) => route.abort());
  await reserve(host, "Bitoon Ko");
  await reserve(host, songs[0]!);
  await openTab(host, "Queue");
  await expect(
    host.getByText("“Bitoon Ko” could not be played."),
  ).toBeVisible();
  await isPlaying(tv);
  await expect(tv.locator(".now-title")).toHaveText(songs[0]!);
});

test("a connection that drops in the middle of a song comes back by itself", async ({
  newTv,
  newPhone,
}) => {
  test.setTimeout(120_000);
  const { tv, host } = await openStage(newTv, newPhone);
  await reserve(host, songs[0]!);
  await reserve(host, songs[1]!);
  await isPlaying(tv);
  await tv.context().setOffline(true);
  await expect(tv.locator("#notice")).toHaveText("Reconnecting…");
  // What has been loaded plays on. The song even ends without a connection.
  await isPlaying(tv);
  await tv.evaluate(
    () => (document.querySelector("video")!.currentTime = 23.5),
  );
  await tv.waitForTimeout(5000);
  await tv.context().setOffline(false);
  await expect(card(tv).getByText(songs[1]!)).toBeVisible();
  await isPlaying(tv);
  await expect(tv.locator("#notice")).toBeEmpty();
});

test("a browser that blocks sound gets one clear button", async ({
  newTv,
  newPhone,
}) => {
  const { tv, host } = await openStage(newTv, newPhone);
  // Chrome decides this from its own history with a site, so the test plays a
  // strict browser: nothing plays until somebody presses something.
  await tv.addInitScript(() => {
    let pressed = false;
    document.addEventListener("keydown", () => (pressed = true), true);
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () {
      return pressed
        ? play.call(this)
        : Promise.reject(new DOMException("No press yet", "NotAllowedError"));
    };
  });
  await tv.reload();
  await reserve(host, songs[0]!);
  const start = tv.getByRole("button", { name: "Press here to start singing" });
  await expect(start).toBeVisible();
  await openTab(host, "Queue");
  await expect(
    host.getByText("Press the button on the TV to start the sound"),
  ).toBeVisible();
  await expect(start).toBeFocused();
  await press(tv, "Enter");
  await isPlaying(tv);
  await expect(start).toBeHidden();
});

const inside = async (part: Locator) => {
  await expect(part).toBeVisible();
  await expect(part).toBeInViewport({ ratio: 0.99 });
};

test("everything fits on every screen, and in full screen", async ({
  newTv,
  newPhone,
}) => {
  test.setTimeout(120_000);
  const { tv, host } = await openStage(newTv, newPhone);
  await host.getByRole("textbox", { name: "Search songs" }).fill("sa");
  const sizes = [
    [1280, 720],
    [1366, 768],
    [1440, 900],
    [1920, 1080],
    [2560, 1246],
    [3840, 2160],
  ] as const;
  for (const title of ["Hanggang sa Huling Tren", "Bangka sa Ilog"]) {
    await reserve(host, title);
  }
  // Checks the card for each size while the video is held back.
  await tv.route("**/player/media**", () => {});
  await openTab(host, "Queue");
  await tv.reload();
  for (const [width, height] of sizes) {
    await tv.setViewportSize({ width, height });
    for (const part of [
      ".singer",
      ".card-title",
      ".card-code",
      ".card .next li",
    ])
      await inside(tv.locator(part).first());
  }
  await tv.unroute("**/player/media**");
  await tv.reload();
  await isPlaying(tv);
  await host.getByRole("button", { name: "Pause" }).click();
  for (const [width, height] of sizes) {
    await tv.setViewportSize({ width, height });
    for (const part of await tv
      .locator(".controls button, .pin-chip, .now, .middle")
      .all())
      await inside(part);
    const buttons = await tv.locator(".controls button").all();
    const tops = await Promise.all(
      buttons.map(async (b) => (await b.boundingBox())!.y),
    );
    expect(
      new Set(tops.map(Math.round)).size,
      `one row at ${width}x${height}`,
    ).toBe(1);
  }
  expect((await new AxeBuilder({ page: tv }).analyze()).violations).toEqual([]);

  await tv.getByRole("button", { name: "Full screen" }).click();
  await expect
    .poll(() => tv.evaluate(() => Boolean(document.fullscreenElement)))
    .toBe(true);
  await inside(tv.getByRole("button", { name: "Leave full screen" }));
  await tv.getByRole("button", { name: "Leave full screen" }).click();
  await expect
    .poll(() => tv.evaluate(() => Boolean(document.fullscreenElement)))
    .toBe(false);
});

test("YouTube: nothing ever covers the player", async ({ newTv, newPhone }) => {
  const { tv, host } = await openStage(newTv, newPhone);
  // YouTube is switched off, so the test answers in the server's place, with a
  // stand-in for YouTube's player.
  await tv.route("**/player/media**", (route) =>
    route.fulfill({
      json: {
        data: { kind: "youtube", videoId: "aaaaaaaaaaa" },
        serverTime: new Date().toISOString(),
      },
    }),
  );
  await tv.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `window.YT = { Player: function (element, { events }) {
        const frame = document.createElement("iframe"); element.replaceWith(frame);
        let state = 5, from = 0; const say = (data) => { state = data; events.onStateChange({ data }); };
        window.fakeYouTube = { say, fail: () => events.onError({ data: 150 }) };
        this.playVideo = () => { window.wasVisible = getComputedStyle(frame).visibility; from = Date.now(); say(1); };
        this.pauseVideo = () => say(2); this.seekTo = this.setVolume = this.mute = this.unMute = () => {};
        this.getCurrentTime = () => state === 1 ? (Date.now() - from) / 1000 : 0; this.destroy = () => frame.remove();
        setTimeout(events.onReady, 50);
      } }; window.onYouTubeIframeAPIReady();`,
    }),
  );
  await reserve(host, songs[0]!);
  await reserve(host, songs[1]!);
  const frame = tv.locator("#stage iframe");
  await expect(frame).toBeVisible();
  expect(
    await tv.evaluate(
      () => (window as unknown as { wasVisible: string }).wasVisible,
    ),
  ).toBe("visible");

  for (const [width, height] of [
    [1280, 720],
    [1440, 900],
    [1920, 1080],
    [2560, 1246],
  ] as const) {
    await tv.setViewportSize({ width, height });
    const player = (await frame.boundingBox())!;
    expect(player.width / player.height).toBeCloseTo(16 / 9, 1);
    // Whatever is drawn at these points must be the player itself.
    const covered = await tv.evaluate(({ x, y, width: w, height: h }) => {
      const wrong = [];
      for (let row = 1; row < 10; row++)
        for (let column = 1; column < 10; column++) {
          const found = document.elementFromPoint(
            x + (w * column) / 10,
            y + (h * row) / 10,
          );
          if (found?.tagName !== "IFRAME")
            wrong.push(found?.className ?? "nothing");
        }
      return wrong;
    }, player);
    expect(covered, `${width}x${height}`).toEqual([]);
    for (const part of [".now-title", ".pin-chip", ".up-next"])
      await inside(tv.locator(part));
  }

  // The menu would cover it, so the video pauses and hides.
  await tv.getByRole("button", { name: "Menu" }).click();
  await expect(frame).toBeHidden();
  await openTab(host, "Queue");
  await expect(host.getByText("Paused", { exact: true })).toBeVisible();
  await tv.getByRole("button", { name: "Back to the song" }).click();
  await expect(frame).toBeVisible();
  await tv.getByRole("button", { name: "Play" }).click();

  // A video that its owner has blocked is passed over.
  await tv.evaluate(() =>
    (
      window as unknown as { fakeYouTube: { fail: () => void } }
    ).fakeYouTube.fail(),
  );
  await expect(host.getByText("Playing", { exact: true })).toBeVisible();
});
