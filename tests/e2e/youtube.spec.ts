import { AxeBuilder } from "@axe-core/playwright";
import { expect } from "@playwright/test";
import { joinAs, openTab, scan, startRoom, test } from "./room";

// In the sample songbook, so these tests do not depend on YouTube.
const link = "https://youtu.be/M7lc1UVf-VE?si=AbCdEfGhIjKlMnOp";
const title = "YouTube Player Demo";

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
