import { test, type Browser, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";
import path from "node:path";
import { openFromGroup } from "../helpers/nav";
import { expect, firstLogIn, OLD_TEACHER, PASSWORD } from "./helpers";

/**
 * A whole class test, three people in three browsers: a teacher from before schools (nobody can sign up as one now, but
 * they keep their own classes) makes a class and sets a test; two students sign up, join with the code and take it; the teacher adds time while they work, closes it, reads who needs help, and lets
 * the one who was cut off carry on.
 */

const BANK = path.join(process.cwd(), "content/subjects/mathematics/topics/algebra/quadratic-equations.questions.json");
const stamp = Date.now().toString(36);

async function signUp(page: Page, name: string, username: string) {
  await page.goto("/signup");
  await page.waitForLoadState("networkidle");
  await page.getByRole("radio", { name: /Secondary school student/ }).check({ force: true });
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Choose a username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await page.getByRole("button", { name: "Create account" }).click();
}

/** A new student's setup, with Mathematics among their subjects. */
async function onboard(page: Page) {
  await page.waitForURL("**/onboarding**", { timeout: 240_000 });
  await page.waitForLoadState("networkidle");
  const next = page.locator(".wizard__foot .btn--primary");
  const maths = page.locator(".course-option", { has: page.locator("strong", { hasText: /^Mathematics$/ }) }).first();
  for (let i = 0; i < 3 && !(await maths.isVisible()); i++) await next.click();
  await maths.click();
  await next.click();
  await next.click();
  await expect(page.getByRole("heading", { name: "Online tutor" })).toBeVisible({ timeout: 60_000 });
  await next.click();
  await next.click();
  await page.waitForURL("**/home", { timeout: 240_000 });
}

async function student(browser: Browser, name: string, username: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  // Everything the server sends this student, to look for an answer in it later.
  const sent: string[] = [];
  page.on("response", (r) => {
    if (/json|html|x-component/.test(r.headers()["content-type"] ?? "")) void r.text().then((t) => sent.push(t), () => undefined);
  });
  await signUp(page, name, username);
  await onboard(page);
  return { page, sent };
}

async function join(page: Page, code: string, name: string) {
  await openFromGroup(page, "Practise", "Classes");
  await page.getByLabel("Class code").fill(code);
  await page.getByRole("button", { name: "Find my class" }).click();
  await expect(page.getByRole("heading", { name: "SS2 Gold" })).toBeVisible();
  await expect(page.getByText("Mrs Adeyemi will not see")).toBeVisible();
  await page.getByLabel("Your name in this class").fill(name);
  await page.getByRole("button", { name: "Join this class" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /agree|tick/i })).toBeVisible(); // not without agreeing
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Join this class" }).click();
  await expect(page.getByText(`Mrs Adeyemi sees you as ${name}`)).toBeVisible();
}

/** Starts the test and answers some of it, leaving it running. */
async function sit(page: Page, answers: number) {
  await page.goto("/home");
  await page.getByRole("link", { name: "Take the test" }).click();
  await page.getByRole("button", { name: "Start the test" }).click();
  await page.waitForURL("**/sit", { timeout: 240_000 });
  await page.waitForLoadState("networkidle");
  expect(await page.evaluate(() => Math.max(...[...document.querySelectorAll(".exam *")].map((e) => e.getBoundingClientRect().right)) - innerWidth)).toBeLessThanOrEqual(1);
  for (let i = 0; i < answers; i++) {
    const option = page.locator(".qv__option").first();
    await option.click();
    await expect(page.locator('.qv__option[aria-checked="true"], .qv__option:has(input:checked)')).toHaveCount(1);
    const next = page.getByRole("button", { name: "Next", exact: false }).last();
    if (i < 4) await next.click();
  }
  // What the screen says is saved is still there after a reload.
  await expect(page.getByText("All answers saved")).toBeAttached({ timeout: 60_000 });
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator(".exam__tab").first()).toContainText(`${answers}/5`);
}

async function handIn(page: Page) {
  await page.getByRole("button", { name: /submit/i }).first().click();
  await page.getByRole("button", { name: "Hand it in" }).click();
  await expect(page.getByText("You've handed it in.")).toBeVisible({ timeout: 180_000 });
}

async function accessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

test("a teacher sets a class test, two students take it, and the results show who needs help", async ({ page, browser }) => {
  test.setTimeout(1_800_000);

  // Teachers can't sign themselves up any more, and are told how they get in.
  await page.goto("/signup");
  await expect(page.getByText("Teachers join with an invitation from their school.")).toBeVisible();
  await expect(page.getByRole("radio", { name: /Teacher/ })).toHaveCount(0);
  await firstLogIn(page, OLD_TEACHER);
  await page.waitForURL("**/teach", { timeout: 240_000 });
  await accessible(page);
  await page.getByRole("link", { name: "Make your first class" }).click();
  await page.getByLabel("Class name").fill("SS2 Gold");
  await page.getByRole("radio", { name: "SS2", exact: true }).check({ force: true });
  await page.getByRole("checkbox", { name: "Mathematics", exact: true }).check({ force: true });
  await page.getByRole("button", { name: "Make the class" }).click();
  await expect(page.getByRole("heading", { name: "Get your students in" })).toBeVisible({ timeout: 180_000 });
  await accessible(page);
  const classUrl = page.url().split("?")[0]!;
  const code = (await page.locator(".tch-board__code > b").innerText()).trim();
  expect(code).toMatch(/^[A-Z0-9]{3} [A-Z0-9]{3}$/);

  // A teacher has no student pages.
  await page.goto("/home");
  await expect(page).toHaveURL(/\/teach$/);

  const ada = await student(browser, "Ada", `ada.${stamp}`);
  await join(ada.page, code, "Ada Obi");
  await accessible(ada.page);
  const bola = await student(browser, "Bola", `bola.${stamp}`);
  await join(bola.page, code.replace(" ", "").toLowerCase(), "Bola Ade");

  // Nor does a student have the teacher's.
  await ada.page.goto(classUrl);
  await expect(ada.page).toHaveURL(/\/home$/);

  await page.goto(`${classUrl}/tests/new`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: /Algebra/ }).first().click();
  await page.getByRole("checkbox", { name: /Quadratic Equations/ }).check();
  await page.getByRole("radio", { name: "5", exact: true }).check({ force: true });
  await page.getByLabel("Title").fill("Quadratics");
  await page.getByRole("button", { name: "Choose the questions" }).click();
  await expect(page.getByRole("heading", { name: "Set this test" })).toBeVisible({ timeout: 180_000 });
  await accessible(page);
  const stems = page.locator(".tch-questions__stem");
  await expect(stems).toHaveCount(5);
  const before = await stems.first().innerText();
  await page.getByRole("button", { name: /Swap/ }).first().click();
  await expect(stems.first()).not.toHaveText(before);
  await page.getByRole("button", { name: "Open the test now" }).click();
  await expect(page.getByText("of 2 handed in")).toBeVisible({ timeout: 180_000 });

  await sit(ada.page, 5);
  const closing = page.locator(".tch-controls > p").first();
  const closedAt = await closing.innerText();
  await page.getByRole("button", { name: "Add time" }).click();
  await accessible(page);
  await page.getByRole("dialog").getByRole("button", { name: "Add 15 minutes" }).click();
  await expect(page.getByText("15 minutes added for everyone")).toBeVisible({ timeout: 180_000 });
  await expect(closing).not.toHaveText(closedAt);
  // Ada hears of it within half a minute, with every answer still in place.
  await expect(ada.page.getByText("Your teacher added 15 minutes.")).toBeVisible({ timeout: 45_000 });
  await expect(ada.page.locator(".exam__tab").first()).toContainText("5/5");
  await accessible(ada.page);
  await handIn(ada.page);
  // On a phone, with nothing cut off at the side.
  await bola.page.setViewportSize({ width: 390, height: 844 });
  await sit(bola.page, 1);
  // No second try.
  await ada.page.goto(`${ada.page.url()}/sit`);
  await expect(ada.page.getByText("You've handed it in.")).toBeVisible();

  // Until it closes nothing a student was sent may give an answer away: no bank ids, keys or explanations.
  const bank = (JSON.parse(readFileSync(BANK, "utf-8")) as { questions: Array<{ id: string; explanation: string }> }).questions;
  for (const { sent } of [ada, bola]) {
    const all = sent.join("\n");
    expect(all).toContain("Quadratics");
    expect(bank.filter((q) => all.includes(q.id) || all.includes(q.explanation)).map((q) => q.id)).toEqual([]);
    expect(all).not.toContain("correctOptionId");
  }

  await page.getByRole("button", { name: "Close it now" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Close it now" }).click();
  await expect(page.getByRole("heading", { name: "Every mark, by name" })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("rowheader", { name: "Ada Obi" })).toBeVisible();
  await expect(page.locator(".tch-help", { hasText: "Bola Ade" })).toContainText("blank");
  await accessible(page);

  // Bola was cut off. The teacher is told the answers are out, then lets them carry on.
  await page.getByRole("button", { name: "Give more time" }).click();
  const more = page.getByRole("dialog");
  await expect(more.getByText("The answers are already out.")).toBeVisible();
  await expect(more.getByRole("checkbox")).toHaveCount(1); // Ada handed in, so is not offered
  await more.getByRole("checkbox", { name: /Bola Ade/ }).check();
  await accessible(page);
  await more.getByRole("button", { name: "Give 1 student 15 minutes" }).click();
  await expect(page.getByText("Still working in extra time:")).toBeVisible({ timeout: 180_000 });
  await expect(page.locator(".tch-help", { hasText: "Bola Ade" })).toHaveCount(0);
  await bola.page.goto("/home");
  await bola.page.getByRole("link", { name: "Carry on" }).click();
  await bola.page.waitForURL("**/sit", { timeout: 240_000 });
  await expect(bola.page.getByText("Your teacher gave you more time.")).toBeVisible();
  await expect(bola.page.locator(".exam__tab").first()).toContainText("1/5");
  await bola.page.waitForLoadState("networkidle");
  await bola.page.getByRole("button", { name: /submit/i }).first().click();
  await bola.page.getByRole("button", { name: "Hand it in" }).click();
  await expect(bola.page.locator(".cls-result__mark")).toContainText("of 5", { timeout: 60_000 });
  await page.reload();
  await expect(page.getByRole("rowheader", { name: "Bola Ade" })).toContainText("+15 min");
  await accessible(page);

  await ada.page.reload();
  await expect(ada.page.locator(".cls-result__mark")).toContainText("of 5", { timeout: 60_000 });
  await expect(ada.page.locator(".cls-review")).toContainText("Answer");
  await expect(ada.page.getByText("Bola")).toHaveCount(0);
  await accessible(ada.page);

  // Bola leaves, and the teacher's lists let them go.
  await bola.page.goto("/classes");
  await bola.page.getByRole("link", { name: "About this class" }).click();
  await bola.page.getByRole("button", { name: "Leave this class" }).click();
  await bola.page.getByRole("dialog").getByRole("button", { name: "Leave the class" }).click();
  await expect(bola.page.getByRole("heading", { name: "Join your teacher's class" })).toBeVisible({ timeout: 180_000 });
  await page.goto(`${classUrl}?tab=overview`);
  await expect(page.getByRole("rowheader", { name: "Ada Obi" })).toBeVisible();
  await expect(page.getByText("Bola Ade")).toHaveCount(0);

  // The log-in page sends a teacher to their classes.
  await page.context().clearCookies();
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Username", { exact: true }).last().fill(OLD_TEACHER);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL("**/teach", { timeout: 180_000 });
  await expect(page.getByRole("link", { name: /SS2 Gold/ }).first()).toBeVisible();
});
