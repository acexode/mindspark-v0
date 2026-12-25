import { expect as base, type Page } from "@playwright/test";

/** Shared by the journeys in this folder, which run one after another on one database (npm run test:e2e:schools). */
/** The dev server compiles a page the first time it is opened, which can take most of a minute on a busy laptop. */
export const expect = base.configure({ timeout: 180_000 });
export const PASSWORD = "harmattan mornings";
const FIRST = process.env.MINDSPARK_OWNER_PASSWORD ?? "";
const EMAIL = process.env.E2E_OWNER_EMAIL ?? "";

export async function logIn(page: Page, name: string, password: string) {
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  if (name.includes("@")) await page.getByRole("radio", { name: "Email" }).check({ force: true }).catch(() => undefined);
  await page.locator('input[name="identifier"]').fill(name);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

/** Logs in someone whose account was made for them: they choose a password and agree to the notice the first time. */
export async function firstLogIn(page: Page, name: string) {
  await logIn(page, name, FIRST);
  const wrong = page.getByRole("alert").filter({ hasText: "don't match" });
  await page.getByLabel("Your new password").or(wrong).first().waitFor({ timeout: 240_000 });
  await page.waitForLoadState("networkidle");
  if (await wrong.isVisible()) await logIn(page, name, PASSWORD);
  else {
    await page.getByLabel("Your new password").fill(PASSWORD);
    await page.getByRole("button", { name: "Save and continue" }).click();
    await page.waitForURL(/privacy\/agree/, { timeout: 240_000 });
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Continue" }).click();
  }
  await page.waitForURL((url) => !/login|new-password|agree/.test(url.pathname), { timeout: 240_000 });
}

export const logInAsOwner = (page: Page) => firstLogIn(page, EMAIL);
/** A teacher who signed up before schools did (scripts/e2e-old-teacher.ts). */
export const OLD_TEACHER = process.env.E2E_OLD_TEACHER ?? "";
