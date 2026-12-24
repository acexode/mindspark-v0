import { expect as base, test, type Browser, type Page } from "@playwright/test";
import { logIn, PASSWORD } from "./helpers";

/** Parents on a phone, from a child's code to the day they unlink. Each person has a browser of their own. */
const PHONE = { width: 390, height: 844 };
const run = Date.now().toString(36).slice(-5);
// Pages are built the first time they are opened, which takes minutes on a small laptop with little memory free. These are ceilings, not waits.
const expect = base.configure({ timeout: 120_000 });
test.setTimeout(1_200_000);

async function phone(browser: Browser): Promise<Page> {
  return (await browser.newContext({ viewport: PHONE })).newPage();
}
const settle = (page: Page) => page.waitForLoadState("networkidle");

async function studentSignUp(page: Page, name: string, level: "Secondary school student" | "University student", signIn: string) {
  await page.goto("/signup");
  await settle(page);
  await page.getByText(level).click();
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel(level.startsWith("Uni") ? "Email" : "Choose a username", { exact: true }).fill(signIn);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/onboarding/, { timeout: 240_000 });
  await settle(page);
}

/** The real wizard: only the subjects step needs an answer. */
async function onboard(page: Page) {
  const next = page.locator(".wizard__foot .btn--primary");
  await next.click();
  await next.click();
  await expect(page.getByText("Step 3 of 6", { exact: true })).toBeVisible();
  const option = page.locator(".course-option").first();
  await option.waitFor();
  if ((await page.locator(".course-option input:checked").count()) === 0) await option.click();
  await next.click();
  await next.click();
  await expect(page.getByRole("heading", { name: "Online tutor" })).toBeVisible({ timeout: 240_000 });
  await next.click();
  await next.click();
  await page.waitForURL("**/home", { timeout: 240_000 });
}

/** The code, on this server's own address: the link beside it names the computer's place on the network. */
async function makeCode(page: Page): Promise<string> {
  await page.goto("/profile/parents");
  await settle(page);
  await page.getByRole("button", { name: /Make a (new )?code/ }).click();
  const card = page.locator(".fam-give__code");
  await expect(card).toBeVisible();
  return `/join/family/${(await card.locator("b").innerText()).replace(/\s/g, "")}`;
}

/** Fills in the parent's sign-up form that is already open. */
async function parentSignUp(page: Page, name: string, signIn: string) {
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email or username").fill(signIn);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
}

/** The parent makes Tobi's account, and gets the one-time password on the screen. */
async function makeTobi(parent: Page, username: string): Promise<string> {
  await parent.goto("/family/add/new");
  await settle(parent);
  await parent.getByLabel("Your child's name").fill("Tobi Obi");
  await parent.getByLabel("Class", { exact: true }).selectOption({ index: 2 });
  await parent.getByLabel("Username").fill(username);
  await parent.getByText("Make one for us").click();
  await parent.getByRole("checkbox", { name: /parent or guardian/ }).check();
  await parent.getByRole("button", { name: "Make the account" }).click();
  await expect(parent.getByRole("heading", { name: "Tobi's account is ready" })).toBeVisible({ timeout: 240_000 });
  return parent.locator(".fam-once dd").nth(1).innerText();
}

test("a code links a parent, a parent makes an account, and unlinking ends it", async ({ browser }) => {
  const ada = await phone(browser);
  await studentSignUp(ada, "Ada Obi", "Secondary school student", `ada.${run}`);
  await onboard(ada);
  const link = await makeCode(ada);

  // The parent opens the link on their own phone, signs up, and comes back to the code.
  const mum = await phone(browser);
  await mum.goto(link);
  await expect(mum.getByRole("heading", { name: "This code links you to Ada as a parent or guardian" })).toBeVisible();
  await expect(mum.getByText("Obi")).toHaveCount(0); // a first name and no more
  await mum.getByRole("link", { name: "Create a parent account" }).click();
  await mum.waitForURL(/signup\/parent/);
  await settle(mum);
  await parentSignUp(mum, "Mrs Obi", `mrs.obi.${run}`);
  await mum.waitForURL(/invited\/family/, { timeout: 240_000 });
  await settle(mum);
  await mum.getByRole("button", { name: "Link me to Ada" }).click();
  await expect(mum.getByText("tick the box to continue")).toBeVisible();
  await mum.getByRole("checkbox").check();
  await mum.getByRole("button", { name: "Link me to Ada" }).click();
  await expect(mum.getByRole("heading", { name: "Ada", level: 1 })).toBeVisible({ timeout: 240_000 });
  await expect(mum.getByText("Ada hasn't started studying here yet.")).toBeVisible();
  const adasPage = mum.url();

  await ada.goto("/profile/parents");
  await expect(ada.getByText("Mrs Obi")).toBeVisible();
  await expect(ada.getByRole("button", { name: /Remove/ })).toHaveCount(0);

  // A second child, with a one-time password, logs in and chooses their own.
  const oneTime = await makeTobi(mum, `tobi.${run}`);
  const tobi = await phone(browser);
  await firstLogIn(tobi, `tobi.${run}`, oneTime);

  // A new password for Ada: the old one is dead, and Ada is out.
  await mum.goto(`${adasPage}/account`);
  await settle(mum);
  await mum.getByRole("button", { name: "Make a one-time password" }).click();
  await mum.getByRole("button", { name: "Make a password" }).click();
  const forAda = await mum.locator(".fam-once dd").nth(1).innerText();
  await ada.goto("/home");
  await expect(ada).toHaveURL(/login|signup/);
  await logIn(ada, `ada.${run}`, PASSWORD);
  await expect(ada.getByText("don't match")).toBeVisible();
  await logIn(ada, `ada.${run}`, forAda);
  await ada.waitForURL(/new-password/, { timeout: 240_000 });

  // The parent unlinks: the page is gone at once.
  await mum.getByRole("button", { name: "Unlink from Ada" }).click();
  await mum.getByRole("button", { name: "Unlink me" }).click();
  await mum.waitForURL(/unlinked/, { timeout: 240_000 });
  await expect(mum.getByRole("heading", { name: "Tobi" })).toBeVisible();
  await expect(mum.getByRole("heading", { name: "Ada" })).toHaveCount(0);
  expect((await mum.goto(adasPage))?.status()).toBe(404);
  expect((await mum.goto(`${adasPage}/report`))?.status()).toBe(404);
});

async function firstLogIn(page: Page, username: string, oneTime: string) {
  await logIn(page, username, oneTime);
  await page.waitForURL(/new-password/, { timeout: 240_000 });
  await settle(page);
  await page.getByLabel("Your new password").fill("my own words here");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await page.waitForURL(/privacy\/agree/, { timeout: 240_000 });
  await settle(page);
  await expect(page.getByText("Your parent or guardian has already read it and agreed.")).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(/home/, { timeout: 240_000 });
}

test("a university student shares only their study days", async ({ browser }) => {
  const zara = await phone(browser);
  await studentSignUp(zara, "Zara Bello", "University student", `zara.${run}@example.com`);
  await onboard(zara);
  const link = await makeCode(zara);

  const dad = await phone(browser);
  await dad.goto("/signup/parent");
  await settle(dad);
  await parentSignUp(dad, "Mr Bello", `mr.bello.${run}`);
  await dad.waitForURL(/family\/add/, { timeout: 240_000 });
  await dad.getByLabel("Code").fill(link.split("/").at(-1)!);
  await dad.getByRole("button", { name: "Continue" }).click();
  await settle(dad);
  await dad.getByRole("button", { name: "Link me to Zara" }).click();
  await expect(dad.getByText("hasn't shared anything yet")).toBeVisible({ timeout: 240_000 });
  const zarasPage = dad.url();

  await zara.goto("/profile/parents");
  await settle(zara);
  await zara.getByRole("checkbox", { name: /Study days/ }).check();
  await expect(zara.getByText("Saved. Change it whenever you like.")).toBeVisible();
  await settle(zara);

  await dad.reload();
  await expect(dad.getByRole("heading", { name: "Study days" })).toBeVisible();
  await expect(dad.getByRole("heading", { name: "Courses" })).toHaveCount(0);
  await expect(dad.getByRole("link", { name: "Open the progress report" })).toHaveCount(0);
  expect((await dad.goto(`${zarasPage}/report`))?.status()).toBe(404);
  expect((await dad.goto(`${zarasPage}/download`))?.status()).toBe(404);

  await zara.getByRole("button", { name: "Remove Mr Bello" }).click();
  await zara.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(zara.getByText("Nobody yet.")).toBeVisible();
  expect((await dad.goto(zarasPage))?.status()).toBe(404);
});

test("a parent downloads a child's record, and deletes the account with their own password", async ({ browser }) => {
  const mum = await phone(browser);
  await mum.goto("/signup/parent");
  await settle(mum);
  await parentSignUp(mum, "Mrs Eze", `mrs.eze.${run}`);
  await mum.waitForURL(/family\/add/, { timeout: 240_000 });
  const oneTime = await makeTobi(mum, `tobi2.${run}`);
  await mum.goto("/family");
  await mum.getByRole("link", { name: "See how Tobi is doing" }).click();
  await mum.getByRole("link", { name: "Tobi's account and privacy" }).click();
  await mum.waitForURL(/account$/);
  const [file] = await Promise.all([mum.waitForEvent("download", { timeout: 240_000 }), mum.getByRole("link", { name: "Download" }).click()]);
  expect(file.suggestedFilename()).toMatch(/\.mindspark$/);
  await mum.getByRole("link", { name: "Delete the account" }).click();
  await mum.waitForURL(/delete$/);
  await settle(mum);
  await mum.getByRole("checkbox").check();
  await mum.getByLabel("Your own password").fill("not my password");
  await mum.getByRole("button", { name: "Delete Tobi's account" }).click();
  await expect(mum.getByLabel("Your own password")).toHaveAttribute("aria-invalid", "true");
  await mum.getByLabel("Your own password").fill(PASSWORD);
  await mum.getByRole("checkbox").check();
  await mum.getByRole("button", { name: "Delete Tobi's account" }).click();
  await mum.waitForURL(/deleted/, { timeout: 240_000 });
  await expect(mum.getByText("The account has been deleted")).toBeVisible();
  await mum.context().clearCookies();
  await logIn(mum, `tobi2.${run}`, oneTime);
  await expect(mum.getByText("don't match")).toBeVisible();
});
