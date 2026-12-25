import { test, expect, type Page } from "@playwright/test";
import { openFromGroup } from "./helpers/nav";

/**
 * WAEC/NECO prep for a signed-up SS3 student: the hub, a subject, theory marked point by point,
 * objective practice, and a timed objective paper through to its review. Subjects are reached by
 * clicking, never by a hardcoded URL. Set SSCE_SHOTS to a folder to save light and dark screenshots.
 */

const SLOW = { timeout: 120_000 };
const shotsDir = process.env.SSCE_SHOTS;

async function shoot(page: Page, name: string) {
  if (!shotsDir) return;
  for (const theme of ["light", "dark"] as const) {
    await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    await page.waitForTimeout(700); // let colour transitions finish
    await page.screenshot({ path: `${shotsDir}/${name}-${theme}.png`, fullPage: true });
  }
  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
}

async function signUpSs3(page: Page) {
  await page.goto("/signup", SLOW);
  // Secondary students sign up with a username; the field appears once the level is chosen.
  await page.getByText("Secondary school student").click();
  await page.getByLabel("Your name").fill("Tolu Exam");
  await page.getByLabel("Choose a username").fill(`ssce_${Date.now()}`);
  await page.getByLabel("Password", { exact: true }).fill("Local-e2e-only-1");
  await page.locator('input[name="terms"]').check();
  await page.locator('input[name="guardian"]').check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/onboarding**", SLOW);

  const next = page.locator(".wizard__foot .btn--primary");
  await page.getByLabel("Class").selectOption("SS3");
  await next.click(); // level -> studies
  await next.click(); // studies -> courses
  await page.getByRole("button", { name: "Select all" }).click();
  await next.click(); // courses -> goal
  await page.getByRole("radio").first().click();
  await next.click(); // goal -> saves
  await expect(page.getByRole("heading", { name: "Online tutor" })).toBeVisible(SLOW);
  await next.click();
  await next.click();
  await page.waitForURL("**/home", SLOW);
}

test("an SS3 student practises WAEC theory and sits an objective paper", async ({ page }) => {
  test.setTimeout(15 * 60_000);
  await signUpSs3(page);

  await openFromGroup(page, "Exams", "WAEC/NECO");
  await expect(page.getByRole("heading", { name: /Five credits/ })).toBeVisible(SLOW);
  await expect(page.locator(".ssce-subject")).toHaveCount(6);
  await shoot(page, "01-hub-empty");

  // A subject, reached by clicking its card.
  await page.locator(".ssce-subject", { hasText: "Physics" }).click();
  await expect(page.getByRole("heading", { name: "Physics", level: 1 })).toBeVisible(SLOW);
  await expect(page.getByText("How the exam is set")).toBeVisible();
  await shoot(page, "02-subject");

  // Theory: the guide stays hidden until an answer is written.
  await page.getByRole("link", { name: /Write your first answer/ }).click();
  await expect(page.locator(".theory__stem")).toBeVisible(SLOW);
  await expect(page.locator(".mark-guide")).toHaveCount(0);
  const answer = page.getByRole("textbox", { name: "Your answer" });
  // Retry only until the click registers (a click before hydration does nothing); the server may then be slow.
  await expect(async () => {
    await answer.fill("(a) The quantity is defined as the rate of change. (b) Using the formula with the given values, the result is 20 with its unit.");
    await page.getByRole("button", { name: /show the marking guide/ }).click({ timeout: 3000 });
    await expect(page.getByRole("button", { name: /Opening the guide/ }).or(page.locator(".mark-guide"))).toBeVisible({ timeout: 3000 });
  }).toPass(SLOW);
  await expect(page.locator(".mark-guide")).toBeVisible(SLOW);
  await shoot(page, "03-theory-guide");
  await page.locator(".mark-guide__point label").first().click();
  await page.getByRole("button", { name: /Save 1 of/ }).click();
  await expect(page.locator(".theory__result")).toContainText("1/", SLOW);
  await shoot(page, "04-theory-saved");

  // Objective practice: one answer, graded on the server.
  await page.getByRole("link", { name: /Physics/ }).first().click();
  await page.getByRole("link", { name: "Practise mixed topics" }).click(SLOW);
  await expect(page.locator(".qv__option").first()).toBeVisible(SLOW);
  await expect(async () => {
    await page.locator(".qv__option").first().click({ timeout: 3000 });
    await expect(page.locator(".qv__option[aria-checked='true'], .practice__feedback").first()).toBeVisible({ timeout: 3000 });
  }).toPass(SLOW);
  // Some questions first ask how sure the student is; saying so checks the answer.
  const sure = page.getByRole("button", { name: /^Fairly sure/ });
  await expect(sure.or(page.locator(".practice__feedback")).first()).toBeVisible(SLOW);
  if (await sure.isVisible()) await sure.click();
  await expect(page.locator(".practice__feedback")).toBeVisible(SLOW);
  await shoot(page, "05-objective-feedback");

  // A timed drill: the score the server counted is kept with it.
  await page.goto("/ssce", SLOW);
  await page.locator(".ssce-subject", { hasText: "Physics" }).click();
  await expect(page.getByRole("heading", { name: "Physics", level: 1 })).toBeVisible(SLOW);
  const subjectUrl = page.url();
  await page.goto(`${subjectUrl}/drill?pace=60`, SLOW);
  for (let i = 1; i <= 10; i++) {
    await expect(page.locator(".practice__count")).toHaveText(new RegExp(`^${i}\\s*/ 10`), SLOW);
    await expect(async () => {
      if (!(await page.locator(".practice__feedback").isVisible())) await page.locator(".qv__option").first().click({ timeout: 3000 });
      if (await sure.isVisible()) await sure.click();
      await expect(page.locator(".practice__feedback")).toBeVisible({ timeout: 3000 });
    }).toPass(SLOW);
    await page.keyboard.press("Enter");
  }
  const score = await page.locator(".drill-done h1").innerText();
  expect(score).toMatch(/^\d+ of 10 right$/);
  await expect(async () => {
    await page.goto(subjectUrl, SLOW);
    await expect(page.locator(".drill-history")).toContainText(score, { timeout: 3000 });
  }).toPass(SLOW);
  await shoot(page, "05b-drill-kept");

  // A timed objective paper, answered in part and submitted.
  await page.goto("/ssce", SLOW);
  await page.locator(".ssce-subject", { hasText: "Physics" }).click();
  await page.getByRole("button", { name: "Start the objective paper" }).click();
  await page.waitForURL("**/ssce/mock/**", SLOW);
  await expect(page.locator(".exam__clock")).toBeVisible(SLOW);
  await expect(page.locator(".exam__tab")).toContainText("/50");
  await expect(async () => {
    await page.locator(".qv__option").first().click();
    await expect(page.locator(".exam__tab")).toContainText("1/50", { timeout: 3000 });
  }).toPass(SLOW);
  await shoot(page, "06-paper");
  // Its results address, opened too early, goes back to the paper with the answer still there.
  await page.waitForTimeout(1500); // answers are sent a moment after they are chosen
  await expect(page.getByText("All answers saved")).toBeVisible(SLOW);
  await page.goto(`${page.url()}/review`, SLOW);
  await expect(page.locator(".exam__clock")).toBeVisible(SLOW);
  await expect(page.locator(".exam__tab")).toContainText("1/50");
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(page.getByText(/49 questions still unanswered/)).toBeVisible();
  await page.getByRole("button", { name: /Submit and see my score/ }).click();
  await page.waitForURL("**/review", SLOW);
  await expect(page.locator(".ssce-result__grade")).toBeVisible(SLOW);
  await expect(page.locator(".utme-hero__score")).toContainText("of 50");
  await shoot(page, "07-review");

  // The hub now reflects the work.
  await page.goto("/ssce", SLOW);
  await expect(page.locator(".utme-countdown b")).toHaveText("1");
  await shoot(page, "08-hub-after");
});

test("a guest SS3 student is asked to sign up", async ({ page }) => {
  test.setTimeout(5 * 60_000);
  await page.goto("/onboarding?guest=1", SLOW);
  const next = page.locator(".wizard__foot .btn--primary");
  await page.locator("#wz-name").fill("Guest Exam");
  await page.getByLabel("Class").selectOption("SS3");
  await next.click();
  await next.click();
  await page.locator(".course-option").first().click();
  await next.click();
  await next.click();
  await expect(page.getByRole("heading", { name: "Online tutor" })).toBeVisible(SLOW);
  await next.click();
  await next.click();
  await page.waitForURL("**/home", SLOW);
  await page.goto("/ssce", SLOW);
  await expect(page.getByRole("heading", { name: /Five credits\. Practise every paper/ })).toBeVisible(SLOW);
});
