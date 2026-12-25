import { expect, test, type Page } from "@playwright/test";
import { onboardGuest } from "./helpers/guest";

/**
 * Joining a room by QR code: which room it is, and that it asks before taking a seat. The address inside the QR code is this
 * computer's own on the network, so its path is opened on the test's address. A class's code: schools/join-link.spec.ts.
 */
const SLOW = { timeout: 240_000 };

/** Where a QR code on the page leads, without the host. */
async function scan(page: Page): Promise<string> {
  const text = (await page.locator(".qr").first().getAttribute("data-text"))!;
  expect(text).toMatch(/^https?:\/\/[^/]+\/join\/room\/[A-Z0-9]+$/);
  return new URL(text).pathname;
}

test("a room's QR code shows which room it is and takes a seat only on Join", async ({ page, browser }) => {
  test.setTimeout(600_000);
  await onboardGuest(page);
  const context = await browser.newContext();
  const friend = await context.newPage();
  await onboardGuest(friend, "Mathematics", "Bola");

  await page.goto("/arena/worlds/regatta");
  await page.getByRole("button", { name: "Open a room" }).click(SLOW);
  await expect(page.getByText("Room code")).toBeVisible(SLOW);
  await friend.goto(await scan(page));
  await expect(friend.getByRole("heading", { name: "Join this room?" })).toBeVisible(SLOW);
  await page.waitForTimeout(1_500);
  await expect(page.getByRole("heading", { name: /^1 player / })).toBeVisible();
  await friend.getByRole("button", { name: "Join the room" }).click();
  await expect(friend.getByText(/^Waiting for/)).toBeVisible(SLOW);
  await expect(page.getByRole("heading", { name: /^2 players/ })).toBeVisible();

  // A code for no room says so beside the box, without leaving the hall.
  const other = await context.newPage();
  await other.goto("/arena");
  await other.getByLabel("Have a room code?").fill("AAAAA");
  await other.getByRole("button", { name: "Join", exact: true }).click();
  await expect(other.getByRole("alert").filter({ hasText: "There is no room with that code" })).toBeVisible(SLOW);
  await context.close();
});
