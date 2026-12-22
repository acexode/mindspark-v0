import { test, expect } from "@playwright/test";
import { onboardGuest } from "./helpers/guest";

/**
 * Interview practice with no model at all (the e2e server has none): choose a session, set it up, and get the list of
 * likely questions that Mindspark builds by itself.
 */
test("an interview set up with no model gives a list of likely questions", async ({ page }) => {
  test.setTimeout(600_000);
  await onboardGuest(page);

  await page.goto("/viva");
  await expect(page.getByRole("heading", { name: "Choose a session" })).toBeVisible({ timeout: 240_000 });
  await page.getByRole("link", { name: /Scholarship/ }).first().click();
  const submit = page.getByRole("button", { name: "Make my list of likely questions" });
  await expect(submit).toBeVisible({ timeout: 240_000 });
  await expect(page.getByText("No model is available just now")).toBeVisible();

  // Too little to ask about: said plainly, and nothing is made.
  await page.getByLabel("Tell the panel about yourself").fill("I am in SS2.");
  await submit.click();
  await expect(page.getByRole("alert").filter({ hasText: "Write a few more lines" })).toBeVisible();

  await page
    .getByLabel("Tell the panel about yourself")
    .fill("I am in SS2 at Government Secondary School, Minna. I enjoy Physics and Mathematics, and I find Chemistry hard. Last year I repaired my uncle's generator and started a repair club at school. I want to study electrical engineering, because light goes off in our town every week.");
  await submit.click();
  await page.waitForURL(/\/viva\/v-[^/]+\/questions$/, { timeout: 240_000 });
  await expect(page.locator(".viva-likely__item").first()).toBeVisible();
  expect(await page.locator(".viva-likely__item").count()).toBeGreaterThanOrEqual(3);
  await expect(page.getByText("with no AI")).toBeVisible();

  // It is kept with the student's sessions, and the report stays quiet about a session that was never held.
  await page.goto("/viva");
  await expect(page.locator(`a[href^="/viva/v-"]`).first()).toBeVisible();
  await page.goto("/report");
  await expect(page.locator(".rpt-sheet")).toBeVisible({ timeout: 240_000 });
  await expect(page.locator(".rpt-sheet")).not.toContainText("Interview practice");
});
