import { expect, test } from "@playwright/test";
import { onboardGuest } from "./helpers/guest";

/** An inequality worked line by line: the sign that should have turned is named, and the answer is drawn on a number line. */
const TIME = Number(process.env.E2E_TEST_MS ?? 600_000);
const SLOW = { timeout: 120_000 };

test("dividing by a negative number without turning the sign is caught, put right and marked", async ({ page }) => {
  test.setTimeout(TIME);
  await onboardGuest(page);
  await page.goto("/workspace/mathematics/algebra/inequalities/q006", SLOW);
  const field = page.locator("math-field");
  await field.waitFor(SLOW);
  const line = async (text: string) => {
    await field.click();
    await page.waitForTimeout(400);
    await page.keyboard.type(text, { delay: 40 });
    await page.keyboard.press("Enter");
  };
  await line("-3x>=9");
  await expect(page.locator(".mw-line.is-ok")).toHaveCount(1, SLOW);
  await line("x>=-3");
  await expect(page.getByText(/turns the inequality sign round/)).toBeVisible(SLOW);
  await page.getByRole("button", { name: "Remove line 2" }).click();
  await line("x<=-3");
  await expect(page.getByRole("img", { name: "Number line: a filled circle at −3, with everything to its left." })).toBeVisible(SLOW);
  await page.getByRole("button", { name: "Submit my answer" }).click();
  await expect(page.getByText("Marked correct")).toBeVisible(SLOW);
});
