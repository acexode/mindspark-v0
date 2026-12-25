import { test, type Page } from "@playwright/test";
import { onboardGuest } from "../helpers/guest";
import { expect, firstLogIn, OLD_TEACHER, PASSWORD } from "./helpers";

/**
 * Joining a teacher's own class by QR code: that it asks before joining, and that the code is still there after signing up
 * or logging in. The teacher is one from before schools (scripts/e2e-old-teacher.ts), as nobody can sign up as one. The
 * address inside the QR code is this computer's own on the network, so its path is opened on the test's address.
 */
const SLOW = { timeout: 240_000 };
const stamp = Date.now().toString(36);

async function fillSignUp(page: Page, name: string, username: string) {
  await page.waitForLoadState("networkidle");
  await page.getByRole("radio", { name: /Secondary school student/ }).check({ force: true });
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Choose a username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await page.getByRole("button", { name: "Create account" }).click();
}

/** Where a QR code on the page leads, without the host. */
async function scan(page: Page): Promise<string> {
  const text = (await page.locator(".qr").first().getAttribute("data-text"))!;
  expect(text).toMatch(/^https?:\/\/[^/]+\/join\/class\/[A-Z0-9]+$/);
  return new URL(text).pathname;
}

test("a class QR code survives sign-up and log-in, and joins only when the student says so", async ({ page, browser }) => {
  test.setTimeout(1_200_000);
  await firstLogIn(page, OLD_TEACHER);
  await page.goto("/teach/classes/new");
  await page.getByLabel("Class name").fill("SS2 Gold");
  await page.getByRole("radio", { name: "SS2", exact: true }).check({ force: true });
  await page.getByRole("checkbox", { name: "Mathematics", exact: true }).check({ force: true });
  await page.getByRole("button", { name: "Make the class" }).click();
  await expect(page.getByRole("heading", { name: "Get your students in" })).toBeVisible(SLOW);
  const link = await scan(page);

  // A guest: told why an account is needed, and the code goes with them through sign-up.
  const context = await browser.newContext();
  const student = await context.newPage();
  await onboardGuest(student, "Mathematics", "Ada Obi");
  await student.goto(link);
  await expect(student.getByText(/We'll keep your class code/)).toBeVisible(SLOW);
  await student.getByRole("link", { name: "Create your account" }).click();
  await expect(student.getByRole("complementary", { name: "Your invitation" })).toContainText(/[A-Z0-9]{3} [A-Z0-9]{3}/, SLOW);
  await fillSignUp(student, "Ada Obi", `invites.ada.${stamp}`);
  await student.waitForURL("**/classes/join?code=*", SLOW);
  await expect(student.getByRole("heading", { name: "SS2 Gold" })).toBeVisible();
  await page.reload();
  await expect(page.locator(".tch-board")).toContainText("No students yet"); // looking is not joining

  // Logged out, the same link waits for them to log in again.
  await context.clearCookies();
  await student.goto(link);
  await student.waitForURL("**/signup", SLOW);
  await student.getByRole("link", { name: "Log in" }).click();
  await expect(student.getByRole("complementary", { name: "Your invitation" })).toBeVisible(SLOW);
  await student.getByRole("textbox", { name: "Username" }).fill(`invites.ada.${stamp}`);
  await student.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await student.getByRole("button", { name: "Log in" }).click();
  await student.waitForURL("**/classes/join?code=*", SLOW);
  await student.getByRole("checkbox").check();
  await student.getByRole("button", { name: "Join this class" }).click();
  await expect(student.getByText("Mrs Adeyemi sees you as Ada Obi")).toBeVisible(SLOW);
  await page.reload();
  await expect(page.locator(".tch-board")).toContainText("1 student");

  // Someone new, all the way through setting up.
  const fresh = await browser.newContext();
  const newcomer = await fresh.newPage();
  await newcomer.goto(link);
  await newcomer.waitForURL("**/signup", SLOW);
  await fillSignUp(newcomer, "Bola Ade", `invites.bola.${stamp}`);
  await newcomer.waitForURL("**/onboarding**", SLOW);
  await newcomer.waitForLoadState("networkidle");
  const next = newcomer.locator(".wizard__foot .btn--primary");
  const maths = newcomer.locator(".course-option", { has: newcomer.locator("strong", { hasText: /^Mathematics$/ }) }).first();
  for (let i = 0; i < 3 && !(await maths.isVisible()); i++) await next.click();
  await maths.click();
  await next.click();
  await next.click();
  await expect(newcomer.getByRole("heading", { name: "Online tutor" })).toBeVisible(SLOW);
  await next.click();
  await next.click();
  await newcomer.waitForURL("**/classes/join?code=*", SLOW);
  await expect(newcomer.getByRole("button", { name: "Join this class" })).toBeVisible();
  await context.close();
  await fresh.close();
});
