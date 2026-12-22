import { expect, test, type Page } from "@playwright/test";

/** Today's sessions must still be there after the student studies one: the plan used to swap it for another. */
const todays = (page: Page) => page.locator(".planner-today .plan-session__title").allTextContents();

test("today's plan stays the same after a session is studied, until it is marked done", async ({ page }) => {
  test.setTimeout(120_000);
  await onboardGuest(page, "Mathematics");
  await page.goto("/planner");
  const examDate = new Date(Date.now() + 120 * 86_400_000).toISOString().slice(0, 10);
  await page.locator('input[type="date"]').first().fill(examDate);
  // Study every day, so the journey also runs on a Sunday.
  for (const day of await page.locator('.planner-day-toggle[aria-pressed="false"]').all()) await day.click();
  await page.getByRole("button", { name: "Build my plan" }).click();
  await expect(page.locator(".planner-today .plan-session").first()).toBeVisible();
  const before = await todays(page);

  // Work on the first session: open its lesson, then answer a practice question on it.
  const link = page.locator(".planner-today .plan-session__go").first();
  const lesson = (await link.getAttribute("href"))!;
  await link.click();
  await page.waitForURL(`**${lesson}`);
  const [, , subject, topic, subtopic] = lesson.split("/");
  await page.goto(`/practice/${subject}/${topic}?subtopic=${subtopic}`);
  await answerOne(page);

  await page.goto("/planner");
  expect(await todays(page)).toEqual(before);
  const first = page.locator(".planner-today .plan-session").first();
  await expect(first).toContainText("You have worked on this today");
  await page.screenshot({ path: test.info().outputPath("planner-after-practice.png"), fullPage: true });

  await first.getByRole("button", { name: /done/i }).click();
  await expect(first).toHaveAttribute("data-status", "done");
  await page.reload();
  expect(await todays(page)).toEqual(before);
});

/** The guest path through the wizard, taking one subject. */
async function onboardGuest(page: Page, subject: string) {
  const next = () => page.locator(".wizard__foot .btn--primary");
  await page.goto("/onboarding?guest=1");
  await page.locator("#wz-name").fill("Ada");
  await next().click();
  await next().click();
  await page.locator(".course-option", { has: page.locator("strong", { hasText: new RegExp(`^${subject}$`) }) }).first().click();
  await next().click();
  await next().click();
  await expect(page.getByRole("heading", { name: "Online tutor" })).toBeVisible({ timeout: 45_000 });
  await next().click();
  await next().click();
  await page.waitForURL("**/home", { timeout: 45_000 });
}

/** Answers the question on screen, whatever it is worth: right or wrong, it changes this subtopic's mastery. */
async function answerOne(page: Page) {
  const card = page.locator(".question-card").last();
  await expect(card).toBeVisible();
  await expect(async () => {
    if (await card.locator(".option").count()) await card.locator(".option").first().click();
    else await card.locator("input, textarea").first().fill("2");
    const check = card.getByRole("button", { name: "Check answer" });
    if (await check.isVisible()) await check.click({ timeout: 1000 });
    else await card.getByRole("button", { name: /^Fairly sure/ }).click({ timeout: 1000 });
    await expect(card.locator(".feedback")).toBeVisible({ timeout: 10_000 });
  }).toPass({ timeout: 45_000 });
}
