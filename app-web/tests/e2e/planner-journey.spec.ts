import { expect, test, type Page } from "@playwright/test";
import { onboardGuest } from "./helpers/guest";

/** Today's sessions must still be there after the student studies one: the plan used to swap it for another. */
const todays = (page: Page) => page.locator(".planner-today .plan-session__title").allTextContents();

test("today's plan stays the same after a session is studied, until it is marked done", async ({ page }) => {
  test.setTimeout(300_000);
  await onboardGuest(page, "Mathematics");
  await page.goto("/planner");
  const examDate = new Date(Date.now() + 120 * 86_400_000).toISOString().slice(0, 10);
  // Typed again until the page has taken it in: a date typed before the page has woken up is lost.
  await expect(async () => {
    await page.locator('input[type="date"]').first().fill("");
    await page.locator('input[type="date"]').first().fill(examDate);
    await expect(page.locator(".setup-summary")).toContainText(/ days/, { timeout: 1000 });
  }).toPass({ timeout: 60_000 });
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
