import { expect, test, type Page } from "@playwright/test";
import { openFromGroup } from "./helpers/nav";

/**
 * UTME prep for a signed-up SS3 student: set it up, sit the short mock (the diagnostic), practise from the day's set it
 * unlocks, and finish a timed drill. Subjects come from the course chosen, never from a name written here.
 */
const SLOW = { timeout: 120_000 };

async function signUpSs3(page: Page) {
  await page.goto("/signup", SLOW);
  await page.getByText("Secondary school student").click();
  await page.getByLabel("Your name").fill("Tolu Utme");
  await page.getByLabel("Choose a username").fill(`utme_${Date.now()}`);
  await page.getByLabel("Password", { exact: true }).fill("Local-e2e-only-1");
  await page.locator('input[name="terms"]').check();
  await page.locator('input[name="guardian"]').check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/onboarding**", SLOW);
  const next = page.locator(".wizard__foot .btn--primary");
  await page.getByLabel("Class").selectOption("SS3");
  await next.click();
  await next.click();
  await page.getByRole("button", { name: "Select all" }).click();
  await next.click();
  await page.getByRole("radio").first().click();
  await next.click();
  await expect(page.getByRole("heading", { name: "Online tutor" })).toBeVisible(SLOW);
  await next.click();
  await next.click();
  await page.waitForURL("**/home", SLOW);
}

/** Chooses an option until the verdict shows. Some questions first ask how sure the student is. */
async function answerOne(page: Page) {
  const verdict = page.locator(".practice__feedback");
  const sure = page.getByRole("button", { name: /^Fairly sure/ });
  await expect(page.locator(".qv__option").first()).toBeVisible(SLOW);
  await expect(async () => {
    // The ratings show before an option is chosen, but can't be pressed yet.
    if (!(await verdict.isVisible()) && !((await sure.isVisible()) && (await sure.isEnabled()))) await page.locator(".qv__option").first().click({ timeout: 3000 });
    if (await sure.isVisible()) await sure.click({ timeout: 3000 });
    await expect(verdict).toBeVisible({ timeout: 5000 });
  }).toPass(SLOW);
}

test("an SS3 student sits a short UTME mock, practises and does a timed drill", async ({ page }) => {
  test.setTimeout(15 * 60_000);
  await signUpSs3(page);

  // The first visit asks for the course, which decides the subjects.
  await openFromGroup(page, "Exams", "UTME");
  await page.waitForURL("**/utme/setup", SLOW);
  await expect(async () => {
    await page.locator(".course-tile").first().click();
    await expect(page.locator(".course-tile").first()).toHaveAttribute("aria-checked", "true", { timeout: 2000 });
  }).toPass(SLOW);
  await page.locator(".setup-summary .btn--primary").click();
  await page.waitForURL((url) => url.pathname === "/utme", SLOW);
  await expect(page.getByText("Unlocks after the diagnostic")).toBeVisible(SLOW);

  // The short mock: one answer, handed in, marked by the server.
  await page.goto("/utme/mock", SLOW);
  await expect(async () => {
    const start = page.getByRole("button", { name: "Take the diagnostic" });
    if (await start.isVisible()) await start.click({ timeout: 3000 });
    await page.waitForURL(/\/utme\/mock\/[^/]+$/, { timeout: 20_000 });
  }).toPass(SLOW);
  await expect(page.locator(".exam__clock")).toBeVisible(SLOW);
  await expect(page.locator(".exam__tab")).toHaveCount(4);
  await expect(async () => {
    await page.locator(".qv__option").first().click();
    await expect(page.locator(".exam__tab").first()).toContainText("1/15", { timeout: 3000 });
  }).toPass(SLOW);
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(page.getByText(/59 questions still unanswered/)).toBeVisible();
  await page.getByRole("button", { name: /Submit and see my score/ }).click();
  await page.waitForURL("**/review", SLOW);
  await expect(page.locator(".utme-hero__range")).toContainText("1 of 60 answered", SLOW);

  // It set the targets, so the day's set is open.
  await page.goto("/utme", SLOW);
  await page.getByRole("link", { name: "Start today's set" }).click();
  await page.waitForURL("**/utme/today", SLOW);
  await expect(page.locator(".practice__count")).toHaveText(/^1\s*\//, SLOW);
  await answerOne(page);
  await page.keyboard.press("Enter");
  await expect(page.locator(".practice__count")).toHaveText(/^2\s*\//, SLOW);

  // A timed drill to its end: the score the server counted is kept on the UTME page.
  await page.goto("/utme", SLOW);
  const subject = (await page.locator(".utme-head__meta .utme-chip:has(.utme-chip__dot)").last().innerText()).trim();
  await page.goto(`/utme/drill?subject=${subject.toLowerCase().replace(/ /g, "-")}&pace=40`, SLOW);
  for (let i = 1; i <= 10; i++) {
    await expect(page.locator(".practice__count")).toHaveText(new RegExp(`^${i}\\s*/ 10`), SLOW);
    await answerOne(page);
    await page.keyboard.press("Enter");
  }
  const score = await page.locator(".drill-done h1").innerText(SLOW);
  expect(score).toMatch(/^\d+ of 10 right$/);
  await expect(async () => {
    await page.goto("/utme", SLOW);
    await expect(page.locator(".drill-history")).toContainText(score, { timeout: 3000 });
  }).toPass(SLOW);
  await expect(page.locator(".drill-history")).toContainText(subject);
});
