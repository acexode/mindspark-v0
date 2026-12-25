import { test, expect, type Page } from "@playwright/test";
import { onboardGuest, setMastery } from "./helpers/guest";

/**
 * The subject map and Why am I stuck? end to end (plan §12, round 8): a student stuck on quadratics finds the
 * subtopic on the map with the keyboard alone, opens its details, follows Why am I stuck? to the weaker subtopic
 * behind it, and on a phone gets the same graph as a list.
 */
const M = "sec.mathematics";
const STUCK: Array<[string, number, number]> = [
  [`${M}.algebra.quadratic-equations`, 25, 6],
  [`${M}.algebra.factorisation`, 30, 5],
  [`${M}.algebra.linear-equations`, 82, 6],
  [`${M}.algebra.expressions`, 91, 8],
  // What expressions and factorisation build on, strong, so the cause is factorisation itself.
  [`${M}.jss-number.directed-numbers`, 90, 6],
  [`${M}.jss-number.lcm-and-hcf`, 90, 6],
  [`${M}.jss-number.whole-numbers-and-primes`, 90, 6],
  [`${M}.number-and-numeration.fractions-and-decimals`, 90, 6],
];
const MAP = "/library/mathematics?view=map&topic=algebra";

/** Tabs from the map's own stage until the named subtopic has focus. */
async function tabTo(page: Page, name: string) {
  await page.locator(".kg-stage").focus();
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const label = await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? "");
    if (label.startsWith(name)) return;
  }
  throw new Error(`${name} never got focus`);
}

test("the map works by keyboard and leads to Why am I stuck?", async ({ page }) => {
  test.setTimeout(600_000);
  const profileId = await onboardGuest(page);
  setMastery(profileId, STUCK);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${MAP}&as=map`);
  await expect(page.locator(".kg-stage")).toBeVisible({ timeout: 240_000 });
  // Nothing chosen: the map has the full width and one line of help, no panel over it.
  await expect(page.locator(".kg-panel")).toHaveCount(0);
  await expect(page.locator(".kg-panel-hint")).toBeVisible();
  const stage = await page.locator(".kg-stage").boundingBox();
  const body = await page.locator(".kg-body").boundingBox();
  expect(stage!.width).toBeGreaterThan(body!.width - 2);

  await tabTo(page, "Quadratic Equations");
  const node = page.locator(".kg-node:focus");
  await expect(node).toHaveAttribute("aria-label", /25%, exploring/);
  await page.keyboard.press("Enter");
  const panel = page.getByRole("complementary", { name: "Quadratic Equations details" });
  await expect(panel).toBeVisible();
  await expect(panel.getByText("25%")).toBeVisible();
  await expect(panel.getByText("Expansion and Factorisation, Linear Equations")).toBeVisible();
  await expect(node).toHaveAttribute("aria-pressed", "true");

  // The chosen node is not hidden under the panel that lies over the map.
  // The map moves just after the panel appears, so this waits for it to settle.
  await expect(async () => {
    const nodeBox = await node.boundingBox();
    const panelBox = await panel.boundingBox();
    expect(nodeBox!.x + nodeBox!.width).toBeLessThanOrEqual(panelBox!.x);
  }).toPass({ timeout: 2_000 });

  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(node).toHaveAttribute("aria-pressed", "false");

  await page.keyboard.press("Enter");
  await expect(panel).toBeVisible();
  await panel.getByRole("link", { name: /Why am I stuck\?/ }).focus();
  await page.keyboard.press("Enter");
  await page.waitForURL("**/learn/mathematics/algebra/quadratic-equations/stuck", { timeout: 240_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Quadratic Equations" })).toBeVisible();
  await expect(page.getByText("Your mastery here is 25% after 6 answers.", { exact: false })).toBeVisible();
  const first = page.locator(".root-card").first();
  await expect(first).toContainText("Start here");
  await expect(first).toContainText("Expansion and Factorisation");
});

test("a finished lesson offers Why am I stuck?, and a long formula says there is more of it", async ({ page }) => {
  test.setTimeout(600_000);
  const profileId = await onboardGuest(page);
  setMastery(profileId, STUCK);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/learn/mathematics/algebra/quadratic-equations");
  const body = page.locator(".lesson-body");
  await expect(body).toBeVisible({ timeout: 240_000 });
  await page.waitForLoadState("networkidle");

  // Every formula carries its words once, and the drawing itself is hidden from a screen reader.
  const formulas = body.locator("[data-tex]");
  expect(await formulas.count()).toBeGreaterThan(5);
  expect(await formulas.evaluateAll((all) => all.filter((f) => f.querySelectorAll(".spoken, .sr-only").length !== 1 || !f.querySelector('.katex-html[aria-hidden="true"]')).length)).toBe(0);
  // One that is wider than the phone can be reached with the keyboard and slid along; one that fits is left alone.
  const blocks = body.locator(".math-block");
  const wrong = () => blocks.evaluateAll((all) => all.filter((b) => (b.scrollWidth - b.clientWidth > 1) !== (b.getAttribute("tabindex") === "0")).length);
  await expect.poll(wrong).toBe(0); // measured again once the maths letters have arrived
  // The page itself never slides sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  await expect(page.locator(".stuck-offers")).toHaveCount(0);
  for (const check of await page.locator(".lesson-check").all()) {
    // The options are mixed for each student. A right answer here would lift them out of being stuck, so pick a wrong one.
    await check.getByRole("radio").filter({ hasNotText: /minus 7|[-−]7/ }).first().click();
    await check.getByRole("button", { name: /check/i }).click();
  }
  await expect(page.getByRole("link", { name: /Why am I stuck on Quadratic Equations/ })).toBeVisible({ timeout: 60_000 });
});

test("on a phone the map opens as a list with the same subtopics", async ({ page }) => {
  test.setTimeout(600_000);
  const profileId = await onboardGuest(page);
  setMastery(profileId, STUCK);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(MAP);
  await expect(page.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true", { timeout: 240_000 });
  await expect(page.locator(".kg-stage")).toHaveCount(0);
  const item = page.locator(".kg-list__item", { hasText: "Quadratic Equations" }).first();
  await expect(item).toBeVisible();
  await expect(item).toContainText("25%");
  await expect(item.getByRole("link", { name: /Quadratic Equations/ })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  // The choice is kept: asking for the map on a phone gives the map, with its panel under it.
  await page.getByRole("button", { name: "Map" }).click();
  await expect(page.locator(".kg-stage")).toBeVisible();
  await expect(page).toHaveURL(/as=map/, { timeout: 240_000 });
});
