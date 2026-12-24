import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { joinAs, openTab, scan, startRoom, test } from "./room";

// In the sample songbook, so these tests do not depend on YouTube.
const link = "https://youtu.be/M7lc1UVf-VE?si=AbCdEfGhIjKlMnOp";
const title = "YouTube Player Demo";

/** Whether the server has a key from Google differs between computers. */
const setSearch = async (phone: Page, canSearchYouTube: boolean) => {
  await phone.route("**/catalog/filters", async (route) => {
    const answer = await route.fetch();
    const body = await answer.json();
    await route.fulfill({
      json: { ...body, data: { ...body.data, canSearchYouTube } },
    });
  });
  await phone.reload();
};

test("a guest searches YouTube and reserves what it finds", async ({
  newTv,
  newPhone,
}) => {
  const tv = await newTv();
  await tv.route("https://www.youtube.com/**", (route) => route.abort());
  await startRoom(tv);
  await tv.getByRole("button", { name: "Control from this screen" }).click();
  const guest = await newPhone();
  await joinAs(guest, await scan(tv, "Room QR code"), "Ana", "Join the room");
  await setSearch(guest, true);
  await openTab(guest, "Songs");
  const box = guest.getByRole("textbox", { name: "Search songs" });
  const beyond = guest.getByRole("region", { name: "YouTube" });
  const go = beyond.getByRole("button", { name: "Search YouTube" });
  await expect(beyond.getByText(/Type a title above/)).toBeVisible();
  await expect(go).toBeHidden();

  // Saved in the sample data under these words, so Google is not asked.
  // At once, while the songbook itself is still searching.
  await box.fill("youtube player demo");
  await go.click();
  await expect(beyond.getByText("1 from YouTube")).toBeVisible();
  expect((await new AxeBuilder({ page: guest }).analyze()).violations).toEqual(
    [],
  );
  await beyond.getByRole("button", { name: `Reserve ${title}` }).click();
  await expect(tv.getByText(title).first()).toBeVisible();

  // Other words need a new search, and old results go away.
  await box.fill("ulan");
  await expect(beyond.getByText("1 from YouTube")).toBeHidden();
  await guest.route("**/youtube-search", (route) =>
    route.fulfill({
      status: 429,
      json: {
        error: { code: "YOUTUBE_SEARCH_LIMIT", message: "", details: {} },
      },
    }),
  );
  await go.click();
  await expect(beyond.getByRole("alert")).toContainText("used up for today");
  await expect(
    beyond.getByRole("link", { name: "Look on YouTube" }),
  ).toBeVisible();
});

test("a guest pastes a YouTube link and reserves the song", async ({
  newTv,
  newPhone,
}) => {
  const tv = await newTv();
  // Only the queue matters here, so YouTube's player stays away.
  await tv.route("https://www.youtube.com/**", (route) => route.abort());
  await startRoom(tv);
  await tv.getByRole("button", { name: "Control from this screen" }).click();
  const guest = await newPhone();
  await joinAs(guest, await scan(tv, "Room QR code"), "Ana", "Join the room");
  await setSearch(guest, false);
  await openTab(guest, "Songs");
  const search = guest.getByRole("textbox", { name: "Search songs" });
  const terms = guest.getByRole("link", { name: "YouTube Terms of Service" });

  await search.fill("ulan");
  await expect(guest.getByText("Ulan sa Bubong")).toBeVisible();
  await expect(
    guest.getByRole("link", { name: "Look on YouTube" }),
  ).toHaveAttribute(
    "href",
    "https://www.youtube.com/results?search_query=ulan%20karaoke",
  );
  await expect(terms).toBeVisible();

  await search.fill("https://www.youtube.com/@channel");
  await expect(guest.getByText(/does not lead to a video/)).toBeVisible();

  await search.fill(`Kantahin natin! ${link}`);
  await expect(guest.getByText(title)).toBeVisible();
  await expect(guest.getByText("YouTube · YouTube Developers")).toBeVisible();
  await expect(guest.getByRole("button", { name: /^\d/ })).toHaveCount(0);
  await expect(guest.getByText("Ulan sa Bubong")).toBeHidden();
  await expect(terms).toBeVisible();
  expect((await new AxeBuilder({ page: guest }).analyze()).violations).toEqual(
    [],
  );
  await guest.getByRole("button", { name: `Reserve ${title}` }).click();
  await expect(tv.getByText(title).first()).toBeVisible();

  await guest.getByRole("button", { name: "Clear search" }).click();
  await search.fill("youtube player");
  await expect(guest.getByText(title)).toBeVisible();
});

test("a video that may not be embedded says so", async ({
  newTv,
  newPhone,
}) => {
  const tv = await newTv();
  await startRoom(tv);
  const host = await newPhone();
  await joinAs(host, await scan(tv, "Host QR code"), "Jun", "Become the host");
  await openTab(host, "Songs");
  let refuse = true;
  await host.route("**/youtube-songs", (route) =>
    refuse
      ? route.fulfill({
          status: 409,
          json: {
            error: {
              details: {},
              code: "VIDEO_UNAVAILABLE",
              message: "YouTube does not let this video play here.",
            },
          },
        })
      : route.continue(),
  );
  await host.getByRole("textbox", { name: "Search songs" }).fill(link);
  await expect(host.getByText(/does not let this video/)).toBeVisible();
  refuse = false;
  await host.getByRole("button", { name: "Try again" }).click();
  await expect(
    host.getByRole("button", { name: `Reserve ${title}` }),
  ).toBeVisible();
});
