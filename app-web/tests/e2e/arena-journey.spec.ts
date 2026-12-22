import { test, expect, type Page } from "@playwright/test";
import { onboardGuest } from "./helpers/guest";

/**
 * The Arena end to end: a guest picks a city on the map, fights Blackout for it with the keyboard and finds the light
 * they won on the map afterwards; then two players share the laptop and nothing is recorded.
 */
async function begin(page: Page, button: RegExp) {
  await page.goto("/arena/blackout?subject=mathematics");
  await expect(page.getByRole("heading", { name: "Bring back the light" })).toBeVisible({ timeout: 240_000 });
  await page.getByRole("button", { name: button }).click();
  await page.locator(".bo-brief button").click({ timeout: 240_000 });
}

test("a battle lights a city, and the light stays on the map", async ({ page }) => {
  test.setTimeout(600_000);
  await onboardGuest(page);
  await begin(page, /^Fight for/);
  for (let i = 0; i < 8; i++) {
    await expect(page.locator(".bo-round")).toContainText(`${i + 1} of 8`);
    await expect(page.locator(".arena-option").first()).toBeEnabled();
    if (i === 2) {
      // A reload in the middle goes back to the same question, not to the opening.
      await page.reload();
      await expect(page.locator(".bo-round")).toContainText("3 of 8");
      await expect(page.locator(".arena-option").first()).toBeEnabled();
    }
    await page.keyboard.press("abcd"[i % 4]!);
    const next = page.locator(".bo-after .btn--primary");
    await expect(next).toBeFocused();
    await page.keyboard.press("Enter");
  }
  const finale = page.locator(".bo-finale");
  await expect(finale.getByRole("link", { name: "See the map" })).toBeVisible();
  const lit = Number((await finale.locator(".bo-finale__city .num").innerText()).replace(/\D/g, ""));
  await finale.getByRole("link", { name: "See the map" }).click();
  await expect(page.locator(".bo-card__state")).toContainText(lit > 0 ? `${lit}% lit` : "In the dark");
});

test("two players on one laptop: locked answers stay hidden, and nothing is recorded", async ({ page }) => {
  test.setTimeout(600_000);
  await onboardGuest(page);
  await begin(page, /Two players/);
  for (let i = 0; i < 8; i++) {
    await expect(page.locator(".bo-round")).toContainText(`${i + 1} of 8`);
    await expect(page.locator(".bo-pad button").first()).toBeEnabled({ timeout: 20_000 });
    await page.keyboard.press("a");
    await expect(page.locator('.bo-pad[data-player="a"] > b')).toHaveText("Locked in");
    await expect(page.locator('.bo-pad[data-player="b"] > b')).toHaveText("Go!");
    await expect(page.locator(".bo-pad button[data-picked]")).toHaveCount(0);
    await page.keyboard.press("l");
    await page.locator(".bo-versus__after .btn").click();
  }
  await expect(page.locator(".bo-finale")).toBeVisible();
  await page.goto("/arena/blackout?subject=mathematics");
  await expect(page.getByText("Nothing yet. Choose a city and take it back.")).toBeVisible();
});
