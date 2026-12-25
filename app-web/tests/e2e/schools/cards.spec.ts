import { readFileSync } from "node:fs";
import path from "node:path";
import { test, type Browser, type Page } from "@playwright/test";
import { getDocumentProxy } from "unpdf";
import { expect, logIn, PASSWORD } from "./helpers";

/**
 * Report cards after they are published: read by a parent on a phone and by the student, and printed by the school.
 * The school, its marks and its people are made by scripts/e2e-seed-cards.ts.
 */
const shots = process.env.E2E_SHOTS;
const snap = async (page: Page, name: string, fullPage = true) => {
  if (shots) await page.screenshot({ path: `${shots}/cards-${name}.png`, fullPage });
};
const LAPTOP = { width: 1366, height: 768 };
const PHONE = { width: 390, height: 844 };

async function signedIn(browser: Browser, name: string, viewport: { width: number; height: number }) {
  const page = await (await browser.newContext({ viewport })).newPage();
  await logIn(page, name, PASSWORD);
  await page.waitForURL((url) => !/login/.test(url.pathname), { timeout: 240_000 });
  return page;
}

/** What the printer gets: the words on each page, and whether every page is A4 the way round it should be. */
async function printed(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  const pdf = await getDocumentProxy(new Uint8Array(await page.pdf({ preferCSSPageSize: true, printBackground: true })));
  return Promise.all(
    Array.from({ length: pdf.numPages }, async (_, i) => {
      const sheet = await pdf.getPage(i + 1);
      const { width, height } = sheet.getViewport({ scale: 1 });
      const text = (await sheet.getTextContent()).items.map((item) => ("str" in item ? item.str : "")).join(" ").replace(/\s+/g, " ");
      return { size: `${Math.round(width)}x${Math.round(height)}`, text };
    }),
  );
}
const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test.describe.configure({ mode: "serial" });
test.setTimeout(900_000);

const seeded = (): Record<"school" | "first" | "second" | "full" | "child", string> => JSON.parse(readFileSync(path.join(process.env.E2E_DATA_DIR ?? "", "e2e-cards.json"), "utf8"));

test("a parent reads the report sheet on a phone", async ({ browser }) => {
  const page = await signedIn(browser, "obi@harmattan.test", PHONE);
  await page.goto("/family");
  await page.locator('a[href^="/family/"]').filter({ hasText: "Ada" }).first().click();
  await expect(page.getByRole("heading", { name: "Report sheets from the school" })).toBeVisible();
  await snap(page, "child-page-phone");
  await page.getByRole("link", { name: /First term, 2026\/2027/ }).click();

  await expect(page.getByRole("heading", { level: 1, name: "First term, 2026/2027" })).toBeVisible();
  const { child, second } = seeded();
  await expect(page.getByText(/Ada's highest mark was in Physics \(82\)/)).toBeVisible();
  await expect(page.getByText("Physics, 2nd test: 12 changed to 16")).toBeVisible();
  // The topics by name, and none of the student's own lesson pages, which a parent can't open.
  await expect(page.getByRole("heading", { name: "Topics to help with" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send these to Ada" })).toBeVisible();
  expect(await page.locator('a[href^="/learn/"]').count()).toBe(0);
  expect(await noSidewaysScroll(page)).toBe(true);
  await snap(page, "parent-phone");
  await snap(page, "parent-phone-top", false);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
  await snap(page, "parent-phone-dark", false);
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));

  await page.getByRole("link", { name: "See the school's report sheet" }).click();
  await expect(page.getByRole("article", { name: "Report sheet for Obi Ada" })).toBeVisible();
  expect(await noSidewaysScroll(page)).toBe(true);
  await snap(page, "parent-paper-phone");

  // The second term is approved and not published: its page isn't there, and nothing mentions it.
  await page.goto(`/family/${child}/results`);
  await expect(page.locator(".rc-list li")).toHaveCount(1);
  await snap(page, "parent-list-phone");
  for (const address of [second, `${second}/print`]) {
    await page.goto(`/family/${child}/results/${address}`);
    await expect(page.getByRole("heading", { name: /couldn.t find that page/ })).toBeVisible();
    await expect(page.getByText("Second term")).toHaveCount(0);
  }
});

test("the student reads it, opens a lesson, and prints one page", async ({ browser }) => {
  const page = await signedIn(browser, "ada.harmattan", LAPTOP);
  await page.goto("/results");
  await expect(page.getByRole("heading", { name: "From your school" })).toBeVisible();
  await snap(page, "student-results");
  await page.getByRole("link", { name: /First term, 2026\/2027/ }).click();
  await expect(page.getByRole("heading", { name: "Start with these lessons" })).toBeVisible();
  await snap(page, "student", false);
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
  await snap(page, "student-dark", false);
  const lesson = await page.locator('.rc-work a[href^="/learn/"]').first().getAttribute("href");

  await page.getByRole("link", { name: "See the school's report sheet" }).click();
  await expect(page.getByRole("button", { name: "Print or save as PDF" })).toBeVisible();
  await snap(page, "student-paper-dark");
  const pages = await printed(page);
  expect(pages.map((p) => p.size)).toEqual(["595x842"]);
  for (const words of ["Harmattan College", "Obi Ada", "Mathematics", "Physical and Health Education", "Signature", "Corrected after publishing", "Prepared with Mindspark"]) expect(pages[0]!.text).toContain(words);
  expect(pages[0]!.text).not.toContain("Start with these lessons");

  await page.goto(lesson!);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const { child, first, second } = seeded();
  await page.goto(`/results/${second}`);
  await expect(page.getByRole("heading", { name: /couldn.t find that page/ })).toBeVisible();
  // The parent's address is not the student's to open.
  await page.goto(`/family/${child}/results/${first}`);
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Topics to help with")).toHaveCount(0);
});

test("the school prints a class, one student and the broadsheet", async ({ browser }) => {
  const page = await signedIn(browser, "halima@harmattan.test", LAPTOP);
  const { school, first, second, full } = seeded();
  const at = `/school/${school}/results/${first}`;

  await page.goto(`${at}/print`);
  await page.getByRole("button", { name: "Print 22 sheets" }).waitFor({ timeout: 240_000 });
  await snap(page, "school-print", false);
  const all = await printed(page);
  expect(all).toHaveLength(22);
  expect(new Set(all.map((p) => p.size))).toEqual(new Set(["595x842"]));
  for (const p of all) for (const words of ["First term report", "Physical and Health Education", "Signature", "Prepared with Mindspark"]) expect(p.text).toContain(words);

  await page.getByLabel("Print for").selectOption({ label: "Obi Ada" });
  await expect(page.getByRole("button", { name: "Print this sheet" })).toBeVisible();
  expect(await printed(page)).toHaveLength(1);

  // The fullest class there is: 60 students, five parts, the year's terms, long comments. Still one page each.
  await page.goto(`/school/${school}/results/${full}/print`);
  await page.getByRole("button", { name: "Print 60 sheets" }).waitFor({ timeout: 240_000 });
  const sixty = await printed(page);
  expect(sixty).toHaveLength(60);
  for (const p of sixty) for (const words of ["Third term report", "Physical and Health", "reading glasses come to school each day.", "Prepared with Mindspark"]) expect(p.text).toContain(words);

  await page.goto(`/school/${school}/results/${second}/print`);
  await expect(page.getByRole("heading", { name: "These results aren't published yet" })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
  await snap(page, "school-not-published", false);

  await page.goto(`${at}/broadsheet`);
  await page.getByRole("button", { name: "Print the broadsheet" }).waitFor({ timeout: 240_000 });
  await snap(page, "school-broadsheet", false);
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
  await snap(page, "school-broadsheet-dark", false);
  const wide = await printed(page);
  expect(wide.map((p) => p.size)).toEqual(["842x595"]);
  for (const words of ["Obi Ada", "Class average", "Place"]) expect(wide[0]!.text).toContain(words);

  await page.setViewportSize(PHONE);
  expect(await noSidewaysScroll(page)).toBe(true);
  await snap(page, "school-broadsheet-phone", false);
});
