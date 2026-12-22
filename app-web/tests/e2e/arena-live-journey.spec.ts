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
  await expect(page.locator('.lv-team[data-team="0"] li')).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Start the game" })).toBeDisabled();
  await friend.getByRole("button", { name: "Join Crocodile" }).click();

  // Real names never leave their own browser.
  await expect(page.locator("body")).not.toContainText("Bola");

  await page.getByRole("button", { name: "Start the game" }).click();
  await answer(page);
  await answer(friend);
  await friend.getByRole("button", { name: "Well played" }).click();
  await expect(page.locator(".lv-feed")).toContainText("Well played");

  // A reload in the middle takes the same seat again.
  await friend.reload();
  await expect(friend.locator(".lv-options")).toBeVisible();

  await friend.getByRole("button", { name: "Leave" }).click();
  await friend.locator(".lv-leave").getByRole("button", { name: "Leave" }).click();
  await friend.waitForURL("**/arena");
  await expect(page.locator(".lv-feed")).toContainText("left");
  await context.close();
});
