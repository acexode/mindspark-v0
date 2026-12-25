import { expect, test, type Page } from "@playwright/test";
import { answerPart, boxFor, questionOnScreen, signUpIgcse, writtenQuestions } from "./helpers/igcse";

/**
 * IGCSE papers for a signed-up student: practise a question with a wrong answer and claim the method marks, sit Paper 2,
 * hand it in, finish the marking, then print one. Set IGCSE_SHOTS to a folder to save pictures on the way.
 */
const SLOW = { timeout: 120_000 };
const shots = process.env.IGCSE_SHOTS;

async function shoot(page: Page, name: string, full = true) {
  if (!shots) return;
  const looks = [["laptop", 1366, 768, "light"], ["phone", 390, 844, "light"], ["laptop-dark", 1366, 768, "dark"]] as const;
  for (const [look, width, height, theme] of looks) {
    await page.setViewportSize({ width, height });
    await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${name} fits ${look}`).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${shots}/papers-${name}-${look}.png`, fullPage: full });
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
}

test("a student practises, sits a paper, marks it and prints one", async ({ page }) => {
  test.setTimeout(20 * 60_000);
  const bank = writtenQuestions();
  await signUpIgcse(page);

  await page.goto("/igcse", SLOW);
  await expect(page.getByRole("heading", { name: "IGCSE Mathematics papers" })).toBeVisible(SLOW);
  await expect(page.locator(".ig-cover details")).toHaveCount(9);
  await shoot(page, "hub-new");

  // Practice: something we can't read is not marked; a wrong answer shows the working, and its method marks can be claimed.
  await page.getByRole("link", { name: "Start" }).click();
  await expect(page.locator(".ig-q")).toBeVisible(SLOW);
  const first = (await questionOnScreen(page, bank))!;
  const typed = first.parts.find((p) => p.answer.kind !== "choice" && p.answer.kind !== "written")!;
  for (const part of first.parts) if (part !== typed) await answerPart(page, first, part);
  await boxFor(page, first, typed).fill("3+");
  await page.getByRole("button", { name: "Mark my answer" }).click();
  await expect(page.locator(".banner--error")).toContainText("nothing has been marked");
  await shoot(page, "practice-unread");
  await boxFor(page, first, typed).fill("√(98765)");
  await expect(page.locator(".ig-box__read .katex").first()).toBeVisible();
  await page.getByRole("button", { name: "Mark my answer" }).click();
  await expect(page.locator(".ig-practice__score")).toBeVisible(SLOW);
  const wrong = page.locator('.ig-result[data-verdict="wrong"]').first();
  await expect(wrong).toBeVisible();
  const boxes = wrong.getByRole("checkbox");
  if ((await boxes.count()) > 0) {
    await boxes.first().check();
    await expect(page.locator(".ig-practice__score small")).toContainText("you ticked");
    await shoot(page, "practice-marked");
    await page.getByRole("button", { name: "I've ticked my marks" }).click();
  }
  await expect(page.getByText("Saved.")).toBeVisible(SLOW);
  await page.getByRole("link", { name: "Next question" }).click();
  await expect(page.getByRole("button", { name: "Mark my answer" })).toBeVisible(SLOW);
  expect((await questionOnScreen(page, bank))?.id).not.toBe(first.id);

  // Paper 2, against the clock.
  await page.goto("/igcse", SLOW);
  await page.getByRole("button", { name: "Sit it on screen" }).first().click();
  await page.waitForURL("**/igcse/paper/*", SLOW);
  await expect(page.locator(".exam__clock")).toContainText("1:59", SLOW);
  await expect(page.getByRole("button", { name: "Calculator" })).toHaveCount(0);
  const cells = page.locator(".palette__cell");
  const count = await cells.count();
  let unread = false;
  let worked = 0;
  for (let i = 0; i < count && (worked < 8 || !unread); i++) {
    await cells.nth(i).click();
    const q = await questionOnScreen(page, bank);
    if (!q) continue;
    expect(q.calculator).not.toBe("yes");
    for (const part of q.parts) await answerPart(page, q, part);
    const last = q.parts.find((p) => p.answer.kind === "number");
    if (!unread && last && worked > 2) {
      await boxFor(page, q, last).fill("12,5");
      unread = true;
    } else if (worked === 1 && last) await boxFor(page, q, last).fill("98765");
    worked++;
    if (worked === 2 || worked === 4) await shoot(page, `exam-${worked}`, false);
  }
  expect(unread).toBe(true);
  // Pictures and tables beside their parts, at each size and in the dark.
  for (const [name, what] of shots ? [["figure", ".ig-q .q-figure"], ["table", ".ig-q .ig-table"]] as const : []) {
    for (let i = count - 1; i >= 0 && (await page.locator(what).count()) === 0; i--) await cells.nth(i).click();
    if ((await page.locator(what).count()) > 0) await shoot(page, `exam-${name}`, false);
  }
  await page.getByRole("button", { name: "List of formulas" }).click();
  await expect(page.getByRole("heading", { name: "List of formulas" })).toBeVisible();
  await shoot(page, "formulas", false);
  await page.getByRole("button", { name: "Back to the question" }).click();
  await expect(page.locator(".exam__save")).toHaveText("All answers saved");
  // The answers are on the server: a reload brings them back.
  await page.reload(SLOW);
  await expect(page.locator(".palette__cell[data-answered]")).toHaveCount(worked, SLOW);

  await page.getByRole("button", { name: "Hand in" }).click();
  await expect(page.locator(".exam-dialog[open]")).toContainText("We can't read one answer");
  await shoot(page, "hand-in", false);
  await page.getByRole("button", { name: "Hand in and mark" }).click();
  await page.waitForURL("**/review", SLOW);
  await expect(page.locator(".ig-total__score")).toContainText("of 100 marks", SLOW);
  const score = async () => Number(await page.locator(".ig-total__score b").textContent());
  const before = await score();
  expect(before).toBeGreaterThan(5);
  await shoot(page, "review");

  // Type the unreadable one again, tick a line of working, and finish.
  const numbers = page.locator(".ig-numbers button");
  for (let i = 0; i < count && (await page.locator(".ig-retype").count()) === 0; i++) await numbers.nth(i).click();
  await page.locator(".ig-retype input").first().fill("98765");
  await page.getByRole("button", { name: "Mark this answer" }).click();
  await expect(page.locator(".ig-retype")).toHaveCount(0, SLOW);
  // Not every question has a line that can be claimed without the right answer.
  const line = page.locator('.ig-result input[type="checkbox"]').first();
  for (let i = 0; i < count && (await line.count()) === 0; i++) await numbers.nth(i).click();
  await line.check();
  await expect.poll(score, SLOW).toBeGreaterThan(before);
  await page.getByRole("button", { name: "I've finished marking" }).click();
  await expect(page.getByText("You have finished marking this paper.")).toBeVisible(SLOW);
  const final = await score();

  // The hub keeps the paper and what it says about the syllabus.
  await page.goto("/igcse", SLOW);
  await expect(page.locator(".ig-past")).toContainText(`${final} of 100 marks`);
  await page.locator(".ig-cover summary").first().click();
  await shoot(page, "hub");

  // Paper 4 to print: the scheme only after saying so.
  await page.getByRole("button", { name: "Print it" }).nth(1).click();
  await page.waitForURL("**/print", SLOW);
  await expect(page.getByText("Paper 4: calculator")).toBeVisible(SLOW);
  await expect(page.locator(".ig-scheme")).toHaveCount(0);
  await shoot(page, "print");
  if (shots) await page.pdf({ path: `${shots}/papers-print.pdf`, preferCSSPageSize: true, format: "A4" });
  await page.getByRole("button", { name: "Open the mark scheme" }).click();
  await page.locator(".exam-dialog[open]").getByRole("button", { name: "Open the mark scheme" }).click();
  await expect(page.getByRole("heading", { name: "Mark scheme" })).toBeVisible(SLOW);
  await shoot(page, "scheme");
  if (shots) await page.pdf({ path: `${shots}/papers-scheme.pdf`, preferCSSPageSize: true, format: "A4" });
  await expect(page.getByRole("link", { name: "Type in my answers" })).toHaveCount(0);
});
