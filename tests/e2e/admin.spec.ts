import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createAccount, oneTimeCode, type Account } from "../accounts";

const accessible = async (page: Page) =>
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

async function signIn(page: Page, { email, password }: Account) {
  await page.goto("/admin");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** The first time: connects an authenticator app, and returns its secret. */
async function connectApp(page: Page) {
  const text = await page.getByText("Or type this key").textContent();
  const secret = text!.split(":")[1]!.trim();
  await page.getByLabel("Six-digit code").fill(oneTimeCode(secret));
  await page.getByRole("button", { name: "Continue" }).click();
  return secret;
}

test("signing in takes a password and a code", async ({ page }) => {
  const account = await createAccount("admin");
  await signIn(page, { ...account, password: "wrong-password-here" });
  await expect(page.getByText("is not right")).toBeVisible();
  await accessible(page);
  await signIn(page, account);
  await expect(page.getByAltText(/QR code/)).toBeVisible();
  await accessible(page);
  await page.getByLabel("Six-digit code").fill("000000");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("That code does not work.")).toBeVisible();
  const secret = await connectApp(page);
  await expect(page.getByRole("heading", { name: "Songs" })).toBeVisible();

  // Next time the app is known, so only its code is asked for.
  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, account);
  await expect(page.getByText("Open your authenticator app")).toBeVisible();
  await expect(page.getByAltText(/QR code/)).toBeHidden();
  await page.getByLabel("Six-digit code").fill(oneTimeCode(secret));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Songs" })).toBeVisible();
});

test("an account that is no admin stops at the door", async ({ page }) => {
  await signIn(page, await createAccount(null));
  await connectApp(page);
  await expect(page.getByText("may not manage songs")).toBeVisible();
});

test("someone adds a native song and publishes it", async ({ page }) => {
  test.setTimeout(120_000);
  const mark = `Zw${Date.now().toString(36)}`;
  await signIn(page, await createAccount("editor"));
  await connectApp(page);
  await accessible(page);

  await page.getByRole("link", { name: "Rights" }).click();
  await page.getByRole("button", { name: "Add a permission" }).click();
  await page.getByLabel("Who gives it").fill(`Studio ${mark}`);
  await page.getByLabel("Where the proof is").fill("Contract 12");
  await page.getByLabel("Valid from").fill("2026-01-01");
  await accessible(page);
  await page.getByRole("button", { name: "Save the permission" }).click();
  await expect(page.getByText(`Studio ${mark}`)).toBeVisible();

  await page.getByRole("link", { name: "Songs" }).click();
  await page.getByRole("link", { name: "Add a song" }).click();
  await page.getByLabel("Title").fill(`Awit ${mark}`);
  await page.getByLabel("Artist").fill("Koro");
  await page.getByRole("button", { name: "Create the draft" }).click();
  const publish = page.getByRole("button", { name: "Publish" });
  await expect(publish).toBeDisabled();

  await page.getByLabel("What do you have?").selectOption("native");
  await page
    .getByRole("combobox", { name: "Who allows it?" })
    .selectOption(`Studio ${mark}: Contract 12`);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Upload the music first")).toBeVisible();
  const samples = "supabase/sample-media";
  await page
    .getByLabel(/Music without the singer/)
    .setInputFiles(`${samples}/samples/d.mp3`);
  await page
    .getByLabel(/Lyrics \(LRC/)
    .setInputFiles(`${samples}/lyrics/walang-uwian.lrc`);
  await expect(page.getByText("The lyrics were saved.")).toBeVisible();
  await expect(page.getByText("5 lines, coloured word by word")).toBeVisible();

  // The preview is the TV's own page, drawing the real lyrics.
  await page.getByRole("button", { name: "Preview as on the TV" }).click();
  const tv = page.frameLocator('iframe[title="Preview"]');
  await tv.getByRole("button", { name: "Play" }).click();
  await expect(tv.getByRole("button", { name: "Pause" })).toBeVisible();
  await tv.getByRole("button", { name: "Forward 10 s" }).click();
  await expect(tv.locator(".lyric.is-current .plain")).toBeVisible();
  await accessible(page);
  await page.getByRole("button", { name: "Close the preview" }).click();

  await page.getByRole("button", { name: "Use these lyrics" }).click();
  await publish.click();
  await expect(page.getByText("Guests can find and reserve it.")).toBeVisible();
  await expect(page.getByText("Song added")).toBeVisible();
});

test("a spreadsheet with mistakes is explained, then imported", async ({
  page,
}) => {
  const mark = `Zi${Date.now().toString(36)}`;
  await signIn(page, await createAccount("editor"));
  await connectApp(page);
  await page.getByRole("link", { name: "Import" }).click();
  const choose = (...rows: string[]) =>
    page.getByLabel("CSV file").setInputFiles({
      name: "songs.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(["title,artist,language", ...rows].join("\n")),
    });
  await choose(`${mark} Isa,Koro,filipino`, ",Koro,fil");
  await expect(
    page.getByRole("heading", { name: "2 things to correct" }),
  ).toBeVisible();
  await expect(page.getByText("Row 3: The title is missing")).toBeVisible();
  await accessible(page);

  await choose(`${mark} Isa,Koro,fil`, `"${mark} Dalawa, at iba",Koro,fil`);
  await expect(page.getByText("2 new songs in songs.csv")).toBeVisible();
  await page.getByRole("button", { name: "Add the songs" }).click();
  await expect(page.getByText("2 added, 0 of them published.")).toBeVisible();
  await page.getByRole("link", { name: "See the songs" }).click();
  await page.getByLabel("Search").fill(mark);
  await expect(page.getByText(`${mark} Dalawa, at iba`)).toBeVisible();
});

test("a YouTube playlist is checked, corrected and added", async ({ page }) => {
  const mark = `Zi${Date.now().toString(36)}`;
  const videoId = (n: number) => `${mark}${n}`.slice(-11).padStart(11, "x");
  // Google is not asked. Its answers are tested in youtube-playlist.test.ts.
  await page.route("**/admin/playlists", (route) =>
    route.fulfill({
      json: {
        data: {
          videos: [
            `${mark} Ulan - Koro (HD Karaoke)`,
            `Koro - ${mark} Araw [Karaoke]`,
            `${mark} Gabi Karaoke`,
            "Not karaoke at all",
          ].map((title, n) => ({
            videoId: videoId(n),
            title,
            channel: "Channel",
          })),
          unplayable: 2,
          isCut: false,
        },
        serverTime: new Date().toISOString(),
      },
    }),
  );
  await signIn(page, await createAccount("editor"));
  await connectApp(page);
  await page.getByRole("link", { name: "Import" }).click();
  const section = page.getByRole("region", { name: "From a YouTube playlist" });
  const show = section.getByRole("button", { name: "Show the videos" });
  await section
    .getByLabel("Playlist link")
    .fill("https://youtu.be/M7lc1UVf-VE");
  await expect(section.getByText("does not lead to a playlist")).toBeVisible();
  await expect(show).toBeDisabled();
  await section
    .getByLabel("Playlist link")
    .fill("https://www.youtube.com/playlist?list=PLabcdefghij");
  await show.click();
  await expect(
    section.getByText("4 videos can play in Kantayo."),
  ).toBeVisible();
  await expect(section.getByText("2 cannot, and were left out.")).toBeVisible();
  await accessible(page);

  await section.getByRole("checkbox", { name: /Not karaoke at all/ }).uncheck();
  await section
    .getByRole("button", { name: `Swap title and artist of Koro - ${mark}` })
    .click();
  await section.getByRole("button", { name: "Check 3 songs" }).click();
  await expect(section.getByText("The artist is missing")).toBeVisible();
  await accessible(page);
  await section.getByLabel("Artist", { exact: true }).nth(2).fill("Koro");
  await section.getByRole("button", { name: "Check 3 songs" }).click();
  await expect(section.getByText("3 new songs in the playlist")).toBeVisible();
  await section.getByRole("button", { name: "Add the songs" }).click();
  await expect(
    section.getByText("3 added, 3 of them published."),
  ).toBeVisible();
  await section.getByRole("link", { name: "See the songs" }).click();
  await page.getByLabel("Search").fill(mark);
  for (const title of ["Araw", "Gabi", "Ulan"])
    await expect(
      page.getByRole("row", { name: `${mark} ${title} Koro Published` }),
    ).toBeVisible();
});

test("reports, open rooms and settings", async ({ page, browser }) => {
  // A room with a TV that will notice when it ends
  const tv = await (await browser.newContext()).newPage();
  await tv.goto("/tv");
  await tv.getByRole("button", { name: "Start karaoke" }).click();
  await expect(tv.getByRole("heading")).toHaveText("Who is hosting?");
  const roomId = await tv.evaluate(() =>
    localStorage.getItem("kantayo.tv.session")!.slice(0, 8),
  );

  await signIn(page, await createAccount("admin"));
  await connectApp(page);
  await page.getByRole("link", { name: "Rooms" }).click();
  await page.getByRole("button", { name: `End Room ${roomId}` }).click();
  await accessible(page);
  await page.getByRole("button", { name: "End for everyone" }).click();
  await expect(tv.getByText("The session has ended.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: `End Room ${roomId}` }),
  ).toHaveCount(0);
  await accessible(page);

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(
    page.getByRole("switch", { name: "Songs from YouTube" }),
  ).toBeChecked();
  await expect(page.getByText(/New searches today: \d+ of 95/)).toBeVisible();
  await accessible(page);

  // Made-up numbers, so that the page can be compared with them
  await page.route("**/admin/reports/songs?*", (route) =>
    route.fulfill({
      json: {
        data: {
          rooms: 4,
          totals: { started: 1234, completed: 1000, failed: 30, playedMs: 9e8 },
          days: [
            {
              day: new URL(route.request().url()).searchParams.get("to"),
              started: 1234,
            },
          ],
          songs: [
            {
              id: "1",
              title: "Awit",
              artist: "Koro",
              started: 9,
              completed: 8,
              failed: 1,
            },
          ],
        },
        serverTime: new Date().toISOString(),
      },
    }),
  );
  await page.getByRole("link", { name: "Reports" }).click();
  await expect(page.getByText("1,234")).toBeVisible();
  await expect(page.getByRole("figure")).toContainText("Songs per day");
  await page.getByText("Show as a table").click();
  await expect(page.getByRole("cell", { name: "1234" })).toBeVisible();
  await accessible(page);
  await page.getByLabel("Period").selectOption("Last 365 days");
  await expect(page.getByRole("figure")).toContainText("Songs per week");
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download the list" }).click();
  expect((await file).suggestedFilename()).toMatch(/^kantayo-songs-.*[.]csv$/);
  await tv.context().close();
});

test("being an admin does not disturb a room in the same browser", async ({
  page,
}) => {
  await page.goto("/tv");
  await page.getByRole("button", { name: "Start karaoke" }).click();
  await expect(page.getByRole("heading")).toHaveText("Who is hosting?");
  await signIn(page, await createAccount("editor"));
  await connectApp(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto("/tv");
  await expect(page.getByRole("heading")).toHaveText("Sali na!");
});
