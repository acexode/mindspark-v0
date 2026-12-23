import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";

/**
 * Two bugs students met: a question about a passage came without the passage, and answering the last unseen question
 * refreshed the page with the whole bank, so the session changed or carried on instead of ending.
 */
const dataDir = process.env.E2E_DATA_DIR ?? "";
const SUB = "sec.english.comprehension-and-summary.cloze-passages";
const BANK = "content/subjects/english/topics/comprehension-and-summary/cloze-passages.questions.json";
/** Some questions also ask how sure you are, with three buttons in place of "Check answer". */
const CHECK = /^(Check answer|Fairly sure)/i;
const ids = () => (JSON.parse(readFileSync(path.join(process.cwd(), BANK), "utf-8")) as { questions: { id: string }[] }).questions.map((q) => q.id);

async function guestWithTwoLeft(page: Page) {
  const next = page.locator(".wizard__foot .btn--primary");
  await page.goto("/onboarding?guest=1");
  await page.locator("#wz-name").fill("Ada");
  await next.click();
  await next.click();
  await page.locator(".course-option", { hasText: "English" }).first().click();
  for (let i = 0; i < 2; i++) await next.click();
  await expect(page.getByRole("heading", { name: "Online tutor" })).toBeVisible({ timeout: 45_000 });
  for (let i = 0; i < 2; i++) await next.click();
  await page.waitForURL("**/home", { timeout: 45_000 });
  const id = (await page.context().cookies()).find((c) => c.name === "mindspark-session")!.value;
  const file = path.join(dataDir, "profiles.json");
  const profiles = JSON.parse(readFileSync(file, "utf-8"));
  const topics = (JSON.parse(readFileSync(path.join(process.cwd(), "content/subjects/english/subject.json"), "utf-8")) as { topics: { id: string }[] }).topics;
  Object.assign(profiles[id], {
    classLevel: "SS2",
    topicPracticeBest: Object.fromEntries(topics.map((t) => [t.id, 100])),
    visitedSubtopicIds: { [SUB]: new Date().toISOString() },
    answeredQuestionIds: { [SUB]: ids().slice(0, -2) },
  });
  writeFileSync(file, JSON.stringify(profiles));
}

test("a passage question shows its passage, and the session ends when it should", async ({ page }) => {
  test.skip(!dataDir, "Needs E2E_DATA_DIR: the folder the server stores its files in.");
  await guestWithTwoLeft(page);
  await page.goto("/practice/english/comprehension-and-summary?subtopic=cloze-passages");
  for (const left of [1, 0]) {
    await expect(page.getByText(`Question ${2 - left} of 2`)).toBeVisible();
    await expect(page.locator(".qv-passage")).toBeVisible();
    const stem = await page.locator(".question-card .question-stem").innerText();
    await expect(async () => {
      await page.locator(".question-card .option").first().click();
      await expect(page.getByRole("button", { name: CHECK })).toBeEnabled({ timeout: 1000 });
    }).toPass({ timeout: 20_000 });
    await page.getByRole("button", { name: CHECK }).click();
    await expect(page.locator(".feedback")).toBeVisible();
    await page.waitForTimeout(700); // the refresh that used to swap the question
    expect(await page.locator(".question-card .question-stem").innerText()).toBe(stem);
    await page.getByRole("button", { name: left ? "Next question" : "Finish session" }).click();
  }
  await expect(page.getByText("Session complete")).toBeVisible();
  await page.waitForTimeout(700);
  await expect(page.getByText("Session complete")).toBeVisible();
});

test("a quiz shows the passage beside its question", async ({ page }) => {
  test.skip(!dataDir, "Needs E2E_DATA_DIR: the folder the server stores its files in.");
  await guestWithTwoLeft(page);
  await page.goto("/quiz/english/topic?topic=comprehension-and-summary");
  await expect(page.locator(".quiz-question")).toBeVisible();
  const dots = page.locator(".palette-dot");
  let shown = 0;
  for (let i = 0; i < (await dots.count()); i++) {
    await dots.nth(i).click();
    if (await page.locator(".passage-split .qv-passage").isVisible()) shown++;
  }
  expect(shown).toBeGreaterThan(0);
});
