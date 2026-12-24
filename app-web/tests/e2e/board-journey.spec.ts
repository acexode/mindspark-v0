import { expect, test, type Page } from "@playwright/test";
import { onboardGuest } from "./helpers/guest";

/**
 * The Board end to end, with no model. A construction is made with the keyboard and lists alone, checked by moving its
 * points and recorded once; and a drawing, once made, is still there after a reload.
 */
/** First visits compile each page in development. */
const TIME = Number(process.env.E2E_TEST_MS ?? 600_000);
const TASK = "/board/construct/mathematics/perpendicular-bisector";

async function add(page: Page, what: string, choices: Record<string, string>) {
  const form = page.locator(".bd-form form");
  await form.getByRole("combobox", { name: "What to add" }).selectOption({ label: what });
  for (const [label, value] of Object.entries(choices)) {
    const list = form.getByRole("combobox", { name: label, exact: true });
    if ((await list.count()) > 0) await list.selectOption({ label: value });
    else await form.getByRole("textbox", { name: label, exact: true }).fill(value);
  }
  await form.getByRole("button", { name: "Add it" }).focus();
  await page.keyboard.press("Enter");
}

test("a construction can be made, checked and recorded without a pointer", async ({ page }) => {
  test.setTimeout(TIME);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await onboardGuest(page);
  await page.goto(TASK);
  await page.getByText("Add by typing").focus();
  await page.keyboard.press("Enter");

  // A line guessed from coordinates looks right and is not enough.
  await add(page, "A point, by its coordinates", { "Across (x)": "0", "Up (y)": "0" });
  await add(page, "A point, by its coordinates", { "Across (x)": "0", "Up (y)": "3" });
  await add(page, "A line through two points", { From: "C", To: "D" });
  await page.getByRole("button", { name: "Check my construction" }).click();
  await expect(page.getByText("It looks right, but it is not built yet")).toBeVisible({ timeout: 60_000 });

  await page.getByRole("button", { name: "Start again" }).click();
  await add(page, "A compass circle", { Centre: "A", "Width in cm": "4" });
  await add(page, "A compass circle", { Centre: "B", "Width in cm": "4" });
  await add(page, "A point where two things cross", { This: "the arc from A", "crosses this": "the arc from B" });
  await add(page, "A line through two points", { From: "C", To: "D" });
  await page.getByRole("button", { name: "Check my construction" }).click();
  await expect(page.getByRole("heading", { name: "It holds." })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Added to your progress in Constructions and Loci.")).toBeVisible();

  await page.goto("/board/construct/mathematics");
  await expect(page.getByRole("link", { name: /Perpendicular bisector of a line/ })).toContainText("Done");
});

test("a drawing saves by itself and comes back", async ({ page }) => {
  test.setTimeout(TIME);
  await onboardGuest(page);
  await page.goto("/board");
  await page.getByRole("button", { name: /^Plain/ }).click();
  await page.waitForURL(/\/board\/b-/, { timeout: 240_000 });
  const sheet = await page.locator(".bd-surface").boundingBox();
  await page.mouse.move(sheet!.x + 200, sheet!.y + 200);
  await page.mouse.down();
  await page.mouse.move(sheet!.x + 420, sheet!.y + 300, { steps: 12 });
  await page.mouse.up();
  await expect(page.locator(".bd-top__save")).toHaveText("Saved", { timeout: 30_000 });
  await page.reload();
  await page.getByRole("button", { name: "What is on the board" }).click();
  await expect(page.getByRole("button", { name: /Pen stroke, ink/ }).first()).toBeVisible();
});

test("60° twice makes 120°, and once is not enough", async ({ page }) => {
  test.setTimeout(TIME);
  page.setDefaultTimeout(120_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await onboardGuest(page);
  await page.goto("/board/construct/mathematics/angle-120");
  await page.getByText("Add by typing").click();
  await add(page, "A compass circle", { Centre: "A", "Width in cm": "3" });
  await add(page, "A point where two things cross", { This: "AB", "crosses this": "the arc from A" });
  await add(page, "A compass circle", { Centre: "C", "Width in cm": "3" });
  await add(page, "A point where two things cross", { This: "the arc from A", "crosses this": "the arc from C" });
  await add(page, "A line from a point through another", { From: "A", To: "D" });
  await page.getByRole("button", { name: "Check my construction" }).click();
  await expect(page.getByText("Take another step of the same width.")).toBeVisible({ timeout: 60_000 });
  await add(page, "A compass circle", { Centre: "D", "Width in cm": "3" });
  await add(page, "A point where two things cross", { This: "the arc from A", "crosses this": "the arc from D" });
  await add(page, "A line from a point through another", { From: "A", To: "F" });
  await page.getByRole("button", { name: "Check my construction" }).click();
  await expect(page.getByRole("heading", { name: "It holds." })).toBeVisible({ timeout: 60_000 });
});

test("inequalities shade the part that is wanted, or the rest, and are still there later", async ({ page }) => {
  test.setTimeout(TIME);
  page.setDefaultTimeout(120_000);
  await onboardGuest(page);
  await page.goto("/board");
  await page.getByRole("button", { name: /^Graph/ }).click();
  await page.waitForURL(/\/board\/b-/, { timeout: 240_000 });
  await page.getByRole("button", { name: "Graphs" }).click();
  const field = page.locator("math-field");
  await field.waitFor({ timeout: 60_000 });
  for (const [i, line] of ["y<2x+1", "x+y<=6", "y>=-2"].entries()) {
    await field.click();
    await page.waitForTimeout(400);
    await page.keyboard.type(line, { delay: 40 });
    await page.keyboard.press("Enter");
    await expect(page.locator(".bd-curve")).toHaveCount(i + 1, { timeout: 60_000 });
  }
  await expect(page.getByText("Below the line. Dashed: points on the edge are not included.")).toBeVisible();
  await expect(page.getByText("The shaded part makes all of them true.")).toBeVisible();
  await page.getByText("Corners of the region").click();
  await expect(page.getByText("(8, −2)").first()).toBeVisible();
  await page.getByText("What I don't want").click();
  await expect(page.getByText("The part left clear is the answer")).toBeVisible();
  await expect(page.locator(".bd-top__save")).toHaveText("Saved", { timeout: 30_000 });
  await page.reload();
  await page.getByRole("button", { name: "Graphs" }).click();
  await expect(page.getByRole("radio", { name: "What I don't want" })).toBeChecked({ timeout: 60_000 });
});
