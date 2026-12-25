import { mkdirSync } from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Response } from "@playwright/test";
import { logIn, logInAsOwner, PASSWORD } from "./helpers";

/**
 * Every page a school, a teacher, a parent and a student of a school can reach by its links, in light and dark: nothing
 * too faint to read, nothing wider than the screen. Pages are found by following links, so a new one is looked at without
 * being listed here. Needs a school with people in it, so it runs on its own:
 *
 *   E2E_SEED_FULL=1 npm run test:e2e:schools -- looks       (E2E_SHOTS=<folder> keeps a picture of each)
 */
test.skip(!process.env.E2E_SEED_FULL, "needs E2E_SEED_FULL=1");
test.setTimeout(1_800_000);
const SHOTS = process.env.E2E_SHOTS;

/** The page's kind: ids and anything else that only says which one are taken out, so one student's page stands for all. */
const kind = (url: URL) => {
  // One student's slip or correction is like another's.
  const query = ["tab", "step", "view", "year", "term"].filter((k) => url.searchParams.has(k)).map((k) => `${k}=${url.searchParams.get(k)}`);
  return url.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/g, "-id-") + (query.length > 0 ? `?${query.join("&")}` : "");
};

async function faults(page: Page, theme: "light" | "dark"): Promise<string[]> {
  await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
  await page.waitForTimeout(400); // colours fade from one theme to the other
  const { violations } = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
  return violations.flatMap((v) => v.nodes.map((n) => `${theme}: ${n.target.join(" ")}: ${n.any[0]?.message ?? v.help}`));
}

async function look(page: Page, who: string, within: RegExp) {
  const seen = new Set<string>();
  const queue = [page.url()];
  const found: Record<string, string[]> = {};
  while (queue.length > 0) {
    const url = new URL(queue.shift()!);
    const name = kind(url);
    if (seen.has(name)) continue;
    seen.add(name);
    // Tried again: the dev server restarts itself now and then after building this many pages.
    let answer: Response | null = null;
    await expect(async () => void (answer = await page.goto(url.href, { timeout: 240_000 }))).toPass({ timeout: 300_000 });
    await page.waitForLoadState("networkidle");
    const status = (answer as Response | null)?.status() ?? 200;
    const wrong = status >= 400 ? [`answered ${status}`] : [...(await faults(page, "light")), ...(await faults(page, "dark"))];
    if (SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS, `${who}${name.replace(/[^a-z0-9]+/gi, "-")}.png`), fullPage: true });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 1) wrong.push(`${over}px wider than a phone`);
    await page.setViewportSize({ width: 1280, height: 720 });
    if (wrong.length > 0) found[name] = [...new Set(wrong)];
    const links = await page.locator("a[href]").evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href));
    queue.push(...links.filter((href) => within.test(new URL(href).pathname) && !href.endsWith("/download") && new URL(href).origin === url.origin && !seen.has(kind(new URL(href)))));
  }
  console.log(`${who}: ${seen.size} pages: ${[...seen].join(", ")}`);
  expect(found).toEqual({});
}

const AS = [
  ["head", "grace@unity.test", /^\/(school|account|teach)\b/],
  ["class-teacher", "ruth@unity.test", /^\/(teach|account)\b/],
  ["parent", "parent@unity.test", /^\/(family|account)\b/],
  ["student", "s0.amina", /^\/(my-school|classes|results|profile)\b/],
  // Schools with a term behind them: marks coming in, results published, registers taken, notices sent.
  ["head-marking", "folake@harmony.test", /^\/school\/[^/]+\/(results|settings)/],
  ["teacher-marking", "tunji@harmony.test", /^\/teach\b/],
  ["head-published", "halima@harmattan.test", /^\/school\/[^/]+\/results/],
  ["parent-results", "obi@harmattan.test", /^\/family\b/],
  ["student-results", "ada.harmattan", /^\/results\b/],
  ["head-days", "comfort@hillcrest.test", /^\/school\/[^/]+(\/(registers|notices).*)?$/],
  ["teacher-days", "peter@hillcrest.test", /^\/teach\b/],
] as const;

for (const [who, name, within] of AS)
  test(`${who}'s pages can be read in light and dark`, async ({ page }) => {
    await logIn(page, name, PASSWORD);
    await page.waitForURL((url) => url.pathname !== "/login", { timeout: 240_000 });
    if (who === "student") await page.goto("/profile/who-can-see");
    if (who === "student-results") await page.goto("/results");
    await look(page, who, within);
  });

test("the owner's pages can be read in light and dark", async ({ page }) => {
  await logInAsOwner(page);
  await look(page, "owner", /^\/(owner|account)\b/);
});
