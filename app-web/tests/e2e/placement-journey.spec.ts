import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { editProfile, onboardGuest } from "./helpers/guest";

const SUBJECT_DIR = path.join(process.cwd(), "content/subjects/mathematics");
type Json = Record<string, unknown>;
const read = (file: string) => JSON.parse(readFileSync(file, "utf-8")) as Json;

/** The bank's keys and each subtopic's class, read from content: how the test plays a student who knows some years' work. */
function answersFrom() {
  const key = new Map<string, { correct: string; sub: string }>();
  for (const file of readdirSync(SUBJECT_DIR, { recursive: true, encoding: "utf-8" })) {
    if (!file.endsWith(".questions.json")) continue;
    for (const q of (read(path.join(SUBJECT_DIR, file)).questions ?? []) as Json[]) key.set(q.id as string, { correct: q.correctOptionId as string, sub: q.subtopicId as string });
  }
  const classOf = new Map<string, string>();
  for (const topic of read(path.join(SUBJECT_DIR, "subject.json")).topics as Json[]) {
    for (const s of topic.subtopics as Json[]) classOf.set(s.id as string, ((s.classLevels ?? topic.classLevels) as string[])[0]!);
  }
  return { key, classOf };
}

async function becomeJss3(page: Page) {
  const id = await onboardGuest(page, "Mathematics");
  editProfile(id, (p) => Object.assign(p, { classLevel: "JSS3", ageBand: "12-13" }));
  return id;
}

/** Answers until the result: right on work from the classes named, "I haven't learnt this yet" on the rest. */
async function answerAll(page: Page, knows: string[]): Promise<number> {
  const { key, classOf } = answersFrom();
  for (let n = 0; n < 15; n++) {
    const form = page.locator("form.pl-question");
    const id = (await form.getAttribute("data-question-id"))!;
    const { correct, sub } = key.get(id)!;
    if (knows.includes(classOf.get(sub)!)) await form.locator(`[data-option-id="${correct}"]`).click();
    else await form.getByText("I haven’t learnt this yet").click();
    await form.getByRole("button", { name: "Next" }).click();
    await expect(page.locator(`form[data-question-id="${id}"]`)).toHaveCount(0, { timeout: 30_000 });
    if (await page.locator(".pl-result").or(page.locator("form.pl-question")).first().getAttribute("class").then((c) => c?.includes("pl-result"))) return n + 1;
  }
  throw new Error("the check did not end");
}

test("a new JSS3 student finds their place, and everything after follows it", async ({ page }) => {
  test.setTimeout(300_000);
  await becomeJss3(page);
  await page.goto("/home");
  await expect(page.getByRole("heading", { name: "Place Value and Large Numbers" })).toBeVisible();
  await page.getByRole("link", { name: /Find my place/ }).click();
  await page.getByRole("button", { name: "Show me the first question" }).click();

  // No key in the page, and a reload asks the same question.
  const form = page.locator("form.pl-question");
  await expect(form).toBeVisible();
  const first = await form.getAttribute("data-question-id");
  const options = await form.locator("[data-option-id]").allTextContents();
  expect(await page.content()).not.toMatch(/correctOptionId|distractorRationale/);
  await page.reload();
  expect(await form.getAttribute("data-question-id")).toBe(first);
  expect(await form.locator("[data-option-id]").allTextContents()).toEqual(options);

  // By keyboard: an arrow key chooses, Enter answers. Then away and back to the same place.
  await form.getByRole("radio").first().focus();
  await page.keyboard.press("ArrowUp");
  await expect(form.getByRole("radio", { name: "I haven’t learnt this yet" })).toBeChecked();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Question 2 of about")).toBeVisible();
  await page.goto("/home");
  await page.getByRole("link", { name: /Carry on from question 2/ }).click();

  const asked = 1 + (await answerAll(page, ["JSS1", "JSS2"]));
  expect(asked).toBeGreaterThanOrEqual(10);
  expect(asked).toBeLessThanOrEqual(12);
  await page.waitForURL("**/placement/mathematics/result");
  const start = (await page.locator(".pl-hero h1 em").textContent())!;
  expect(start).not.toBe("Place Value and Large Numbers");
  await expect(page.locator(".pl-result")).not.toContainText(/pass(ed)? the|fail|score/i);

  // Home sends them to the same lesson, with no marks invented, and does not ask again.
  await page.goto("/home");
  await expect(page.locator(".next-up h2")).toHaveText(start);
  await expect(page.locator(".pl-offer")).toHaveCount(0);
  await expect(page.locator(".stat-chip.is-xp dd")).toHaveText("0");
  await expect(page.locator(".stat-chip.is-answered dd")).toHaveText("0");

  // The subject page says what was passed over, and it still opens.
  await page.goto("/library/mathematics");
  await expect(page.locator(".outline-row.is-locked")).toHaveCount(0);
  await page.locator(".subtopic-chip.is-placed").first().click();
  await page.waitForURL("**/learn/mathematics/**");
  await expect(page.locator(".lesson-page")).toBeVisible();

  // They can change their mind.
  await page.goto("/placement/mathematics/result");
  await page.getByRole("button", { name: "Start from the beginning instead" }).click();
  await page.waitForURL("**/library/mathematics");
  await expect(page.locator(".subtopic-chip.is-placed")).toHaveCount(0);
  await expect(page.locator(".outline-row.is-locked").first()).toBeVisible();
});

test("the offer goes away when declined, and stays reachable from the subject page", async ({ page }) => {
  test.setTimeout(300_000);
  await becomeJss3(page);
  await page.goto("/home");
  await page.getByRole("button", { name: /from the beginning/ }).click();
  await expect(page.locator(".pl-offer")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".pl-offer")).toHaveCount(0);
  await page.goto("/library/mathematics");
  await expect(page.locator(".pl-offer")).toHaveCount(0);
  await page.getByRole("link", { name: "Find my place" }).click();
  await expect(page.getByRole("button", { name: "Show me the first question" })).toBeVisible();
});
