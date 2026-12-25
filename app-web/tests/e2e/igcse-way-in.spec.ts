import { expect, test, type Page } from "@playwright/test";

/**
 * A Cambridge IGCSE student from the sign-up page to daily use: they say so once, and from then on no page names a
 * Nigerian class, exam or price. The second test is an SS2 student joining as before.
 */
const SLOW = { timeout: 180_000 };
const FORBIDDEN = /\b(WAEC|NECO|JAMB|UTME|SSCE|NERDC|JSS ?[1-3]?|SS ?[1-3])\b|₦|\bnaira\b|\bokada\b|Nigerian/i;

const next = (page: Page) => page.locator(".wizard__foot .btn--primary");
const curriculum = (page: Page, name: RegExp) => page.getByRole("radiogroup", { name: "Curriculum" }).getByRole("radio", { name });

async function signUp(page: Page, name: string) {
  await page.goto("/signup", SLOW);
  await page.waitForLoadState("networkidle");
  await expect(async () => {
    await page.getByText("Secondary school student").click();
    await expect(page.getByLabel("Choose a username")).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await expect(page.locator(".choice-card", { hasText: "Secondary school student" })).toContainText("Cambridge IGCSE");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Choose a username").fill(`${name.toLowerCase()}${Date.now().toString(36)}`);
  await page.locator('input[type="password"]').first().fill("a long test phrase 42");
  for (const box of await page.locator('.auth-form input[type="checkbox"]').all()) await box.check();
  await page.locator('.auth-form button[type="submit"]').click();
  await page.waitForURL("**/onboarding", SLOW);
  await page.waitForLoadState("networkidle");
}

/** Everything a student could read or hear on the page, labels and placeholders included. */
async function words(page: Page): Promise<string> {
  return page.evaluate(() => {
    const said = [...document.querySelectorAll("body [aria-label], body [placeholder], body [title], body [alt]")].flatMap((el) => ["aria-label", "placeholder", "title", "alt"].map((a) => el.getAttribute(a) ?? ""));
    return [document.title, document.body.innerText, ...said].join("\n");
  });
}

async function clean(page: Page, path?: string) {
  if (path) await page.goto(path, SLOW);
  // The tutor page has no heading, so wait for the page's own words rather than one.
  await expect(page.locator("main.app-content")).toContainText(/\w{3}/, SLOW);
  await page.waitForLoadState("networkidle");
  const text = await words(page);
  const at = FORBIDDEN.exec(text);
  expect(at && text.slice(Math.max(0, at.index - 60), at.index + 60), `${new URL(page.url()).pathname} says "${at?.[0]}"`).toBeNull();
}

test("an IGCSE student joins and never meets another curriculum", async ({ page }) => {
  test.setTimeout(900_000);
  await signUp(page, "Sam");

  await curriculum(page, /Cambridge IGCSE/).click();
  await expect(page.getByText("Mathematics (Extended) is ready now.")).toBeVisible();
  await expect(page.locator("#wz-class option")).toHaveText(["IGCSE year 1", "IGCSE year 2"]);
  await expect(page.getByText("Schools also call these Year 10 and Year 11, or Grade 9 and Grade 10.")).toBeVisible();
  await page.locator("#wz-class").selectOption("IGCSE2");
  await next(page).click();

  await expect(page.getByRole("button", { name: "Cambridge IGCSE" })).toHaveAttribute("aria-pressed", "true");
  expect(FORBIDDEN.exec(await words(page))).toBeNull();
  await next(page).click();

  await expect(page.locator(".course-option")).toHaveCount(1);
  await expect(page.locator(".course-option")).toHaveAttribute("aria-pressed", "true");
  await next(page).click();
  await next(page).click();
  await expect(page.getByRole("heading", { name: "Online tutor" })).toBeVisible(SLOW);
  await next(page).click();
  await expect(page.locator(".wizard-summary")).toContainText("IGCSE year 2");
  await next(page).click();
  await page.waitForURL("**/home", SLOW);

  await clean(page);
  await expect(page.getByRole("link", { name: /Practise for your IGCSE papers/ })).toHaveAttribute("href", "/igcse");
  const menu = await page.evaluate(() => [...document.querySelectorAll("nav a")].map((a) => a.getAttribute("href")));
  for (const href of ["/utme", "/ssce", "/challenges"]) expect(menu).not.toContain(href);

  await clean(page, "/library");
  await page.locator(".library-card").first().click();
  await page.waitForURL("**/library/igcse-mathematics", SLOW);
  await clean(page);
  await expect(page.getByText("Every topic, for both years")).toBeVisible();
  await expect(page.locator(".outline-row.is-locked")).toHaveCount(0);
  await clean(page, "/library/igcse-mathematics?view=map");

  await page.goto("/library/igcse-mathematics", SLOW);
  await page.locator(".subtopic-chip", { hasText: /Lesson ·/ }).first().click();
  await expect(page.locator(".lesson-body")).toBeVisible(SLOW);
  await clean(page);

  const pages = ["/practice", "/quiz", "/tutor", "/planner", "/results", "/homework", "/viva", "/board", "/skills", "/mistakes", "/progress", "/report", "/classes", "/arena/weekly", "/profile"];
  for (const path of pages) await clean(page, path);

  // The Nigerian pages are not theirs, even by address.
  for (const path of ["/challenges", "/library/mathematics", "/viva/new/oral-english"]) expect((await page.goto(path, SLOW))?.status(), path).toBe(404);
});

test("an SS2 student joins as before", async ({ page }) => {
  test.setTimeout(480_000);
  await signUp(page, "Ada");
  await expect(curriculum(page, /Nigerian curriculum/)).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#wz-class")).toHaveValue("SS2");
  await expect(page.locator("#wz-class option")).toHaveText(["JSS1", "JSS2", "JSS3", "SS1", "SS2", "SS3"]);
  await next(page).click();
  for (const exam of ["WAEC", "NECO", "JAMB"]) await expect(page.getByRole("button", { name: exam, exact: true })).toHaveAttribute("aria-pressed", "false");
  await next(page).click();

  const courses = page.locator(".course-option");
  await expect(courses.first()).toBeVisible();
  expect(await courses.count()).toBeGreaterThan(5);
  await expect(page.locator(".course-option.is-on")).toHaveCount(0);
  await expect(courses.filter({ hasText: "IGCSE" })).toHaveCount(0);
  await courses.filter({ hasText: /^.{0,3}Mathematics/ }).first().click();
  await next(page).click();
  await next(page).click();
  await expect(page.getByRole("heading", { name: "Online tutor" })).toBeVisible(SLOW);
  await next(page).click();
  await next(page).click();
  await page.waitForURL("**/home", SLOW);
  await expect(page.getByRole("link", { name: /IGCSE/ })).toHaveCount(0);
  const menu = await page.evaluate(() => [...document.querySelectorAll("nav a")].map((a) => a.getAttribute("href")));
  expect(menu).not.toContain("/igcse");
  await page.goto("/library/mathematics", SLOW);
  await expect(page.getByText("Showing SS2 topics")).toBeVisible(SLOW);
  await expect(page.getByText(/Topics unlock in order/)).toBeVisible();
});
