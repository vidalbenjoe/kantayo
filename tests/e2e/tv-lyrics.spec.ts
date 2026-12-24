import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import {
  joinAs,
  openTab,
  reserve,
  scan,
  seek,
  startRoom,
  test,
  video,
} from "./room";

const byWord = "Walang Uwian Hanggang Umaga";
const byLine = "Yakapin ang Umaga";
const bySyllable = "Yugyog sa Sala";

async function sing(
  newTv: () => Promise<Page>,
  newPhone: () => Promise<Page>,
  title: string,
) {
  const tv = await newTv();
  await startRoom(tv);
  const host = await newPhone();
  await joinAs(host, await scan(tv, "Host QR code"), "Jun", "Become the host");
  await openTab(host, "Songs");
  await host.getByRole("textbox", { name: "Search songs" }).fill(title);
  await reserve(host, title);
  await isPlaying(tv);
  return { tv, host };
}
const isPlaying = (tv: Page) =>
  expect.poll(async () => (await video(tv))?.playing).toBe(true);
const note = (tv: Page) => tv.locator(".lyric-note");
const current = (tv: Page) => tv.locator(".lyric.is-current");

/** How much of the current line has its new colour, in px. */
const sungWidth = (tv: Page) =>
  tv.evaluate(() =>
    Array.from(
      document.querySelectorAll<HTMLElement>(".lyric.is-current .row"),
    ).reduce((sum, row) => {
      const sung = row.querySelector<HTMLElement>(".sung")!;
      if (sung.style.opacity !== "1") return sum;
      // A browser shortens "inset(a a a a)" to "inset(a)".
      const hidden = parseFloat(sung.style.clipPath.split(" ")[1] ?? "0");
      return sum + row.clientWidth - Math.max(0, hidden);
    }, 0),
  );

test("a whole song: intro, countdown, words, break and end", async ({
  newTv,
  newPhone,
}) => {
  const { tv, host } = await sing(newTv, newPhone, byWord);
  await expect(note(tv)).toHaveText(/Singing starts in 0:0[56]/);
  await expect(note(tv)).toHaveText("●●●");
  const [top, bottom] = [0, 1].map((n) => tv.locator(".lyric").nth(n));
  await expect(top!.locator(".plain")).toHaveText("Isa dalawa tatlo apat");
  await expect(bottom!.locator(".plain")).toHaveText(
    "Niño’t niña, kumanta’t sumayaw",
  );
  await expect(note(tv)).toHaveText("●");
  await expect(note(tv)).toBeEmpty();
  await expect(current(tv).locator(".plain")).toHaveText(
    "Isa dalawa tatlo apat",
  );
  // The line that has been sung makes room for the one after the next.
  await expect(top!.locator(".plain")).toHaveText(
    "Walang uwian hanggang umaga",
  );
  await expect(current(tv).locator(".plain")).toHaveText(
    "Niño’t niña, kumanta’t sumayaw",
  );

  await seek(host, 16_000);
  await expect(note(tv)).toHaveText(/Instrumental · 0:(11|10)/);
  await expect(tv.locator(".lyric .plain")).toHaveCount(0);
  await seek(host, 28_000);
  await expect(current(tv).locator(".plain")).toHaveText("Lima anim pito walo");
  await seek(host, 36_000);
  await expect(tv.locator(".lyric .plain")).toHaveCount(0);
  await expect(note(tv)).toBeEmpty();
  await expect(tv.getByRole("heading")).toHaveText("Sali na!");
});

test("pausing, jumping and refreshing keep lyrics and music together", async ({
  newTv,
  newPhone,
}) => {
  const { tv, host } = await sing(newTv, newPhone, byWord);
  await seek(host, 13_100);
  await expect(current(tv).locator(".plain")).toHaveText(
    "Walang uwian hanggang umaga",
  );
  await openTab(host, "Queue");
  await host.getByRole("button", { name: "Pause" }).click();
  await expect.poll(async () => (await video(tv))!.playing).toBe(false);
  // The next frame replaces the last guess with the exact position.
  await tv.waitForTimeout(200);
  const width = await sungWidth(tv);
  await tv.waitForTimeout(700);
  expect(await sungWidth(tv)).toBe(width);

  // Four words of 0.6 s: at 28.5 s, two and a half have been sung.
  await seek(host, 28_500);
  await expect(current(tv).locator(".plain")).toHaveText("Lima anim pito walo");
  const share = async () =>
    (await sungWidth(tv)) /
    (await current(tv)
      .locator(".row")
      .evaluate((row) => row.clientWidth));
  expect(await share()).toBeGreaterThan(0.5);
  expect(await share()).toBeLessThan(0.75);
  await host.getByRole("button", { name: "Play" }).click();
  await isPlaying(tv);
  await tv.reload();
  await isPlaying(tv);
  await expect(current(tv).locator(".plain")).toHaveText(
    /Lima|Tuloy ang kantahan/,
  );
});

test("a line without word times never pretends to have them", async ({
  newTv,
  newPhone,
}) => {
  const { tv, host } = await sing(newTv, newPhone, byLine);
  await seek(host, 5500);
  await expect(current(tv)).toBeVisible();
  const seen = await tv.evaluate(async () => {
    const shares = new Set<string>();
    const until = performance.now() + 5000;
    while (performance.now() < until) {
      await new Promise(requestAnimationFrame);
      for (const sung of document.querySelectorAll<HTMLElement>(".sung"))
        shares.add(
          sung.style.opacity === "1"
            ? (sung.style.clipPath.split(" ")[1] ?? "all")
            : "none",
        );
    }
    return [...shares].sort();
  });
  // Everything or nothing
  expect(seen).toEqual(["all", "none"]);
});

test("a video that has lyrics in the picture never gets ours", async ({
  newTv,
  newPhone,
}) => {
  const { tv } = await sing(newTv, newPhone, "Alon at Buhangin");
  await expect(tv.locator(".lyrics")).toHaveCount(0);
  await expect(tv.locator("#stage video")).toBeVisible();
});

test("words change colour when they are heard", async ({ newTv, newPhone }) => {
  const { tv, host } = await sing(newTv, newPhone, byWord);
  await seek(host, 5000);
  // Listens to the music itself. A beep starts with every word of this song.
  const result = await tv.evaluate(async () => {
    const context = new AudioContext();
    const ear = context.createAnalyser();
    ear.fftSize = 256;
    const music = document.querySelector<HTMLVideoElement>(".main-media")!;
    context.createMediaElementSource(music).connect(ear);
    ear.connect(context.destination);
    const samples = new Float32Array(ear.fftSize);
    const heard: number[] = [];
    const seen: number[] = [];
    let frames = 0;
    let wasLoud = false;
    let words = { line: "", ends: [] as number[], next: 0 };
    const from = performance.now();
    while (music.currentTime < 15.5) {
      const now = await new Promise(requestAnimationFrame);
      frames++;
      ear.getFloatTimeDomainData(samples);
      const isLoud = Math.max(...samples) > 0.15;
      if (isLoud && !wasLoud && now - (heard[heard.length - 1] ?? 0) > 300)
        heard.push(now);
      wasLoud = isLoud;

      const row = document.querySelector(".lyric.is-current .row");
      const text = row?.querySelector(".plain")?.firstChild;
      if (!row || !text) continue;
      const line = text.textContent!;
      if (line !== words.line) {
        const left = row.getBoundingClientRect().left;
        const starts = [...line.matchAll(/\S+/g)].map(({ index }) => {
          const range = document.createRange();
          range.setStart(text, 0);
          range.setEnd(text, index);
          return index ? range.getBoundingClientRect().right - left : 0;
        });
        words = { line, ends: starts, next: 0 };
      }
      const sung = row.querySelector<HTMLElement>(".sung")!;
      const hidden = parseFloat(sung.style.clipPath.split(" ")[1] ?? "0");
      const x =
        sung.style.opacity === "1" ? row.clientWidth - Math.max(0, hidden) : 0;
      while (
        words.next < words.ends.length &&
        x > words.ends[words.next]! + 1
      ) {
        seen.push(now);
        words.next++;
      }
    }
    return {
      heard,
      seen,
      framesPerSecond: (frames * 1000) / (performance.now() - from),
    };
  });
  // Words are 600 ms apart, so a word and its own beep are always closest. A
  // busy computer may skip the frames of a beep, which then has no partner.
  const errors = result.seen.flatMap((at) => {
    const distances = result.heard.map((beep) => Math.round(at - beep));
    const own = distances.sort((a, b) => Math.abs(a) - Math.abs(b))[0]!;
    return Math.abs(own) < 300 ? [own] : [];
  });
  console.log(
    `highlight minus sound, in ms: ${errors.join(" ")}; ${Math.round(result.framesPerSecond)} frames per second`,
  );
  expect(result.seen).toHaveLength(12);
  expect(errors.length).toBeGreaterThanOrEqual(10);
  expect(Math.max(...errors.map(Math.abs))).toBeLessThan(100);
});

test("drawing lyrics leaves the TV almost idle", async ({
  newTv,
  newPhone,
}) => {
  const newTimedTv = async () => {
    const tv = await newTv();
    await tv.addInitScript(() => {
      const spent: number[] = [];
      Object.assign(window, { spent });
      const original = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (draw) =>
        original((now) => {
          const from = performance.now();
          draw(now);
          spent.push(performance.now() - from);
        });
    });
    return tv;
  };
  const { tv, host } = await sing(newTimedTv, newPhone, bySyllable);
  await seek(host, 3500);
  await expect(current(tv).locator(".plain")).toHaveText(
    "Talon sa tarabiya ng lahat",
  );
  await tv.waitForTimeout(3000);
  const spent = await tv.evaluate(
    () => (window as unknown as { spent: number[] }).spent,
  );
  const average = spent.reduce((sum, ms) => sum + ms, 0) / spent.length;
  console.log(`script per frame: ${average.toFixed(2)} ms on average`);
  expect(average).toBeLessThan(4);
});

test("a broken or missing background does not stop the song", async ({
  newTv,
  newPhone,
}) => {
  const newPoorTv = async () => {
    const tv = await newTv();
    await tv.route("**/f.webm*", (route) => route.abort());
    return tv;
  };
  const { tv, host } = await sing(newPoorTv, newPhone, bySyllable);
  await expect(tv.locator(".scene video")).toHaveCount(0);
  await seek(host, 4200);
  await expect(current(tv).locator(".plain")).toHaveText("Yugyog sa sala");
});

test("a TV that can play only one file keeps the music", async ({
  newTv,
  newPhone,
}) => {
  const newSimpleTv = async () => {
    const tv = await newTv();
    // Starting a second file stops the first, as on some TVs.
    await tv.addInitScript(() => {
      const { play } = HTMLMediaElement.prototype;
      HTMLMediaElement.prototype.play = function () {
        for (const other of document.querySelectorAll("video"))
          if (other !== this) other.pause();
        return play.call(this);
      };
    });
    return tv;
  };
  const { tv } = await sing(newSimpleTv, newPhone, bySyllable);
  await expect(tv.locator(".scene video")).toHaveCount(0);
  await isPlaying(tv);
});

test("lyrics settings show at once, and stay on this TV", async ({
  newTv,
  newPhone,
}) => {
  const { tv, host } = await sing(newTv, newPhone, byWord);
  await seek(host, 27_500);
  await openTab(host, "Queue");
  await host.getByRole("button", { name: "Pause" }).click();
  await expect(tv.getByText("Paused", { exact: true })).toBeVisible();
  await tv.getByRole("button", { name: "Menu" }).click();
  await tv.getByRole("button", { name: "Lyrics settings" }).click();
  const press = (name: string) => tv.getByRole("button", { name }).click();
  const look = () =>
    tv.locator("#stage .lyric.is-current").evaluate((line) => ({
      size: parseFloat(getComputedStyle(line).fontSize),
      colour: getComputedStyle(line.querySelector(".sung")!).color,
    }));
  const stageWidth = () => sungWidth(tv);

  expect(await look()).toEqual({ size: 88, colour: "rgb(255, 96, 112)" });
  await press("Change size");
  await expect.poll(async () => (await look()).size).toBe(112);
  await press("Change colour");
  await expect
    .poll(async () => (await look()).colour)
    .toBe("rgb(92, 147, 255)");
  const before = await stageWidth();
  await press("Later");
  await press("Later");
  await expect.poll(stageWidth).toBeLessThan(before);
  await expect(tv.getByText("Timing: 0.10 s later")).toBeVisible();
  await press("Darker");
  await expect(tv.locator("#stage .shade")).toHaveCSS("opacity", "0.5");
  expect((await new AxeBuilder({ page: tv }).analyze()).violations).toEqual([]);

  await press("Done");
  await tv.reload();
  await expect(tv.locator("#stage .shade")).toHaveCSS("opacity", "0.5");
  await expect.poll(async () => (await look()).size).toBe(112);
});

test("long lines fit on every screen at the largest size", async ({
  newTv,
  newPhone,
}) => {
  const newLargeTv = async () => {
    const tv = await newTv();
    await tv.addInitScript(() =>
      localStorage.setItem("kantayo.tv.lyrics", '{"size":"extra"}'),
    );
    return tv;
  };
  const { tv, host } = await sing(newLargeTv, newPhone, byLine);
  await seek(host, 13_500);
  await openTab(host, "Queue");
  await host.getByRole("button", { name: "Pause" }).click();
  await expect(current(tv).locator(".row")).toHaveCount(2);
  for (const [width, height] of [
    [1280, 720],
    [1440, 900],
    [1920, 1080],
    [2560, 1246],
    [3840, 2160],
  ] as const) {
    await tv.setViewportSize({ width, height });
    await expect(current(tv).locator(".row")).toHaveCount(2);
    // Measured in one go, and again if the lines were just being redrawn.
    await expect(async () => {
      const found = await tv.evaluate(() => {
        const box = (element: Element) => element.getBoundingClientRect();
        const rows = [...document.querySelectorAll(".lyric .row")].map(box);
        return {
          rows: rows.length,
          left: Math.min(...rows.map((row) => row.left)),
          right: Math.max(...rows.map((row) => row.right)),
          above:
            Math.min(...rows.map((row) => row.top)) -
            box(document.querySelector(".middle")!).bottom,
          below:
            box(document.querySelector(".up-next")!).top -
            Math.max(...rows.map((row) => row.bottom)),
        };
      });
      const where = `${width}x${height}`;
      expect(found.rows, where).toBe(3);
      expect(found.left, where).toBeGreaterThanOrEqual(width * 0.045);
      expect(found.right, where).toBeLessThanOrEqual(width * 0.955);
      expect(found.above, where).toBeGreaterThanOrEqual(-1);
      expect(found.below, where).toBeGreaterThanOrEqual(-1);
    }).toPass({ timeout: 5000 });
  }
});
