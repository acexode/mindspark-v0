import { test, type Browser, type Page } from "@playwright/test";
import { expect, logIn, PASSWORD } from "./helpers";

/**
 * Where the three parts meet, in one class of the school made by scripts/e2e-seed-students.ts: the administrator adds a
 * student and prints the slip, the student logs in and agrees, the subject teacher sets a test, the student takes it, and
 * a parent with the code from the same slip reads the mark. Then the school takes the parent off again.
 */
test.setTimeout(1_500_000);
const LONG = { timeout: 240_000 };
const SHOTS = process.env.E2E_SHOTS;
const shot = (page: Page, name: string) => (SHOTS ? page.screenshot({ path: `${SHOTS}/joined-${name}.png`, fullPage: true }) : Promise.resolve());

async function as(browser: Browser, name: string, password: string, width = 1280): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width, height: 844 } })).newPage();
  await logIn(page, name, password);
  await page.waitForURL((url) => url.pathname !== "/login", LONG);
  return page;
}

test("from the school's list to a mark on a parent's phone", async ({ browser }) => {
  /* The school. */
  const grace = await as(browser, "grace@unity.test", PASSWORD);
  await grace.waitForURL(/\/school\/[^/]+/);
  const school = `/school/${new URL(grace.url()).pathname.split("/")[2]}`;
  await grace.goto(`${school}/students/add`);
  await grace.waitForLoadState("networkidle");
  await grace.getByLabel("Paste your list").fill("Surname\tFirst name\tClass\nLawal\tHalima\tSS1 Gold");
  await grace.getByRole("button", { name: "Read the list" }).click();
  await grace.getByRole("button", { name: "Add 1 student" }).click();
  await expect(grace.getByRole("heading", { name: /on your list/ })).toBeVisible();
  await grace.goto(`${school}/students`);
  await grace.getByRole("link", { name: "Lawal Halima" }).click();
  await grace.waitForURL(/students\/[^/]+$/, LONG);
  const studentPage = grace.url();
  await grace.getByRole("link", { name: "Make a log-in" }).click();
  await grace.getByRole("checkbox", { name: /told parents/ }).check();
  await grace.getByRole("button", { name: /Make .*slip/ }).click();
  const slip = grace.locator(".slip").first();
  await expect(slip).toBeVisible();
  await shot(grace, "slip");
  const [username, oneTime] = await slip.locator(".slip__key").allInnerTexts();

  /* The student. */
  const halima = await as(browser, username!, oneTime!);
  await halima.getByLabel("Your new password").fill(PASSWORD);
  await halima.getByRole("button", { name: "Save and continue" }).click();
  await halima.waitForURL(/privacy\/agree/, LONG);
  for (const box of await halima.getByRole("checkbox").all()) await box.check();
  await halima.getByRole("button", { name: "Continue" }).click();
  await halima.waitForURL(/my-school\/agree/, LONG);
  await expect(halima.getByLabel("What should Mindspark call you?")).toHaveValue(""); // the list says "Lawal Halima"
  await halima.getByLabel("What should Mindspark call you?").fill("Halima");
  await halima.getByRole("checkbox").check();
  await halima.getByRole("button", { name: "I agree" }).click();
  await halima.waitForURL(/\/home/, LONG);

  /* The teacher: a school's class has no joining code, and its test goes to the school's list. */
  const samuel = await as(browser, "samuel@unity.test", PASSWORD);
  await samuel.getByRole("link", { name: /SS1 Gold Mathematics/ }).first().click();
  await samuel.waitForURL(/\/teach\/classes\//, LONG);
  const room = samuel.url().split("?")[0]!;
  await expect(samuel.locator(".tch-board")).toBeVisible();
  await expect(samuel.locator(".tch-board__code")).toHaveCount(0);
  await expect(samuel.getByRole("navigation", { name: "This class" }).getByRole("link")).toHaveText(["Tests", "Students", "Overview", "Topics"]);
  await shot(samuel, "class");
  await samuel.goto(`${room}/tests/new`);
  await samuel.waitForLoadState("networkidle");
  await samuel.locator("button", { hasText: /Algebra|Number/ }).first().click();
  await samuel.locator('input[type="checkbox"]:visible').first().check();
  await samuel.getByRole("radio", { name: "5", exact: true }).check({ force: true });
  await samuel.getByLabel("Title").fill("Week one");
  await samuel.getByRole("button", { name: "Choose the questions" }).click();
  await samuel.getByRole("button", { name: "Open the test now" }).click(LONG);
  await expect(samuel.getByText("of 1 handed in")).toBeVisible();

  await halima.goto("/home");
  await halima.getByRole("link", { name: "Take the test" }).click();
  await halima.getByRole("button", { name: "Start the test" }).click();
  await halima.waitForURL("**/sit", LONG);
  await halima.waitForLoadState("networkidle");
  await halima.locator(".qv__option").first().click();
  await halima.getByRole("button", { name: /submit/i }).first().click();
  await halima.getByRole("button", { name: "Hand it in" }).click();
  await expect(halima.getByText("You've handed it in.")).toBeVisible();

  /* The parent, with a code from the same school, on a phone. */
  await grace.goto(studentPage);
  await grace.waitForLoadState("networkidle");
  await expect(grace.getByRole("heading", { name: "Parents and guardians" })).toHaveCount(0);
  await grace.getByRole("button", { name: "Make a parent's code" }).click();
  const code = (await grace.locator(".sl-code b").innerText()).replace(/\s/g, "");
  const mum = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await mum.goto(`/join/family/${code}`);
  await mum.getByRole("link", { name: "Create a parent account" }).click();
  await mum.waitForURL(/signup\/parent/, LONG);
  await mum.waitForLoadState("networkidle");
  await mum.getByLabel("Your name").fill("Mrs Lawal");
  await mum.getByLabel("Email or username").fill("mrs.lawal.journey");
  await mum.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await mum.getByRole("checkbox").check();
  await mum.getByRole("button", { name: "Create account" }).click();
  await mum.waitForURL(/invited\/family/, LONG);
  await mum.waitForLoadState("networkidle");
  await mum.getByRole("checkbox").check();
  await mum.getByRole("button", { name: /Link me to/ }).click();
  await mum.waitForURL(/\/family\/[^/]+$/, LONG);
  const childPage = mum.url();
  await expect(mum.getByText("Week one")).toHaveCount(0); // still open for the class

  await samuel.getByRole("button", { name: "Close it now" }).first().click();
  await samuel.getByRole("dialog").getByRole("button", { name: "Close it now" }).click();
  await expect(samuel.getByRole("heading", { name: "Every mark, by name" })).toBeVisible();
  await expect(samuel.getByRole("rowheader", { name: "Lawal Halima" })).toBeVisible();
  await mum.goto(childPage);
  await expect(mum.getByText("Week one")).toBeVisible();
  await expect(mum.getByRole("heading", { name: "Halima", level: 1 })).toBeVisible();
  await expect(mum.getByText("hasn't started studying")).toHaveCount(0);
  await shot(mum, "parent");

  /* The code went to the wrong person after all. */
  await grace.goto(studentPage);
  await grace.waitForLoadState("networkidle");
  await shot(grace, "student");
  await grace.getByRole("button", { name: "Remove Mrs Lawal" }).click();
  await grace.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();
  await expect(grace.getByRole("button", { name: "Remove Mrs Lawal" })).toHaveCount(0);
  expect((await mum.goto(childPage))?.status()).toBe(404);
  await grace.setViewportSize({ width: 390, height: 844 });
  for (const page of ["classes", "staff"]) {
    await grace.goto(`${school}/${page}`);
    await grace.locator("table").first().waitFor();
    expect(await grace.evaluate(() => [...document.querySelectorAll("table")].every((t) => t.getBoundingClientRect().right <= innerWidth + 1))).toBe(true);
    await shot(grace, `${page}-phone`);
  }
});
