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
