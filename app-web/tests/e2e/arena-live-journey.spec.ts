import { test, expect, type Page } from "@playwright/test";
import { onboardGuest } from "./helpers/guest";

/**
 * A live room between two browsers: one opens it, the other joins with the code, both play at once and each sees what
 * the other does without reloading.
 */
const answer = async (page: Page) => {
  const options = page.locator(".lv-options button");
  await expect(options.first()).toBeEnabled({ timeout: 30_000 });
  await options.first().click();
  await expect(page.locator('.lv-options button[data-state="right"]')).toBeVisible();
};

test("two students in a live room: join by code, choose teams, race, and leave", async ({ page, browser }) => {
  test.setTimeout(600_000);
  await onboardGuest(page);
  const context = await browser.newContext();
  const friend = await context.newPage();
  await onboardGuest(friend, "Mathematics", "Bola");

  await page.goto("/arena");
  await expect(page.getByRole("heading", { name: "The River Chooses" })).toBeVisible({ timeout: 240_000 });
  await page.getByRole("link", { name: "Play this world" }).click();
  await page.getByRole("button", { name: "Open a room" }).click({ timeout: 240_000 });
  await expect(page.getByText("Room code")).toBeVisible({ timeout: 240_000 });
  const code = page.url().split("/").at(-1)!;

  await friend.goto("/arena");
  await friend.getByLabel("Have a room code?").fill(code.toLowerCase());
  await friend.getByRole("button", { name: "Join", exact: true }).click();
  await expect(friend.getByText(/^Waiting for/)).toBeVisible({ timeout: 240_000 });

  // The host sees them arrive, and sees them change sides.
  await expect(page.getByRole("heading", { name: /^2 players/ })).toBeVisible();
  await expect(page.locator('.lv-team[data-team="1"] li')).toHaveCount(1);
  await friend.getByRole("button", { name: "Join Kingfisher" }).click();
  // The first action in a room may have to wait for the dev server to build its route.
  await expect(page.locator('.lv-team[data-team="0"] li')).toHaveCount(2, { timeout: 60_000 });
  await expect(page.getByRole("button", { name: "Start the game" })).toBeDisabled();
  await friend.getByRole("button", { name: "Join Crocodile" }).click();

  // The class screen: opened by the host only, it follows the room and takes no seat.
  const opening = page.waitForEvent("popup");
  await page.getByRole("link", { name: "Show on the big screen" }).click();
  const screen = await opening;
  await expect(screen.locator(".ls-code")).toHaveAttribute("aria-label", code.split("").join(" "), { timeout: 240_000 });
  await expect(screen.locator(".ls-sides li")).toHaveCount(2);
  await expect(page.getByRole("heading", { name: /^2 players/ })).toBeVisible();
  await expect(friend.getByText("The music is on the big screen.")).toBeVisible({ timeout: 60_000 });
  await friend.getByRole("button", { name: "Effects only here" }).click();
  await expect(friend.getByRole("button", { name: "Sound: Effects only. Change" })).toBeVisible();
  const other = await context.newPage();
  await other.goto(`/arena/live/${code}/screen`);
  await expect(other.getByRole("heading", { name: "Only the host can open the big screen" })).toBeVisible({ timeout: 240_000 });
  await other.close();
  await friend.getByRole("button", { name: "Join Kingfisher" }).click();
  await expect(screen.locator('.ls-sides [data-team="0"] li')).toHaveCount(2);
  await friend.getByRole("button", { name: "Join Crocodile" }).click();

  // Real names never leave their own browser.
  await expect(page.locator("body")).not.toContainText("Bola");

  await page.getByRole("button", { name: "Start the game" }).click();
  await answer(page);
  await answer(friend);
  await expect(screen.locator(".ls-lead")).toContainText(/in front|All level/);
  await expect(screen.locator(".ls-clock b")).toHaveText(/^\d:\d\d$/);
  await expect(screen.locator(".lv-options, .lv-question, .lv-cheers")).toHaveCount(0);
  await expect(screen.locator("body")).not.toContainText("Ada");
  // Within reach even when a long explanation has grown the question panel over the scene.
  // Watched from before it is said: the big screen shows a message for seven seconds only.
  const heard = Promise.all([expect(page.locator(".lv-feed")).toContainText("Well played"), expect(screen.locator(".ls-news")).toContainText("Well played")]);
  await friend.getByRole("button", { name: "Well played" }).click({ timeout: 15_000 });
  await heard;

  // A reload in the middle takes the same seat again.
  await friend.reload();
  await expect(friend.locator(".lv-options")).toBeVisible();

  await friend.getByRole("button", { name: "Leave" }).click();
  await friend.locator(".lv-leave").getByRole("button", { name: "Leave" }).click();
  await friend.waitForURL("**/arena");
  await expect(page.locator(".lv-feed")).toContainText("left");
  await context.close();
});
