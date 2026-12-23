import { expect, test, type Page } from "@playwright/test";
import { editProfile, onboardGuest } from "./helpers/guest";

/**
 * Sketching beside a question, with no model. In a timed quiz a sketch is still there after the next question and back,
 * and its keys never answer the question. A theory question about a construction offers the Board without giving the
 * method away or losing what was typed.
 */
const TIME = Number(process.env.E2E_TEST_MS ?? 600_000);
const SLOW = { timeout: 120_000 };
const THEORY = "sec.mathematics.further-algebra-geometry.constructions-and-loci.q009";

async function drawOn(page: Page) {
  const sheet = page.locator(".bd-pad .bd-surface");
  await expect(sheet).toBeVisible(SLOW);
  const box = (await sheet.boundingBox())!;
  await page.mouse.move(box.x + 90, box.y + 140);
  await page.mouse.down();
  await page.mouse.move(box.x + 260, box.y + 240, { steps: 12 });
  await page.mouse.up();
}
const strokes = (page: Page) => expect(page.locator(".bd-pad canvas[aria-label]")).toHaveAttribute("aria-label", /stroke|line|pen/i, SLOW);

/** A signed-up SS3 student: exam prep needs an account. */
async function signUpSs3(page: Page) {
  await page.goto("/signup", SLOW);
  await page.getByText("Secondary school student").click();
  await page.getByLabel("Your name").fill("Tolu Exam");
  await page.getByLabel("Choose a username").fill(`sketch_${Date.now()}`);
  await page.getByLabel("Password", { exact: true }).fill("Local-e2e-only-1");
  await page.locator('input[name="terms"]').check();
  await page.locator('input[name="guardian"]').check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/onboarding**", SLOW);
  const next = page.locator(".wizard__foot .btn--primary");
  await page.getByLabel("Class").selectOption("SS3");
  await next.click();
  await next.click();
  await page.getByRole("button", { name: "Select all" }).click();
  await next.click();
  await page.getByRole("radio").first().click();
  await next.click();
  await expect(page.getByRole("heading", { name: "Online tutor" })).toBeVisible(SLOW);
  await next.click();
  await next.click();
  await page.waitForURL("**/home", SLOW);
}

test("a sketch in a quiz survives the next question and back, and never answers it", async ({ page }) => {
  test.setTimeout(TIME);
  const id = await onboardGuest(page);
  editProfile(id, (p) => Object.assign(p, { classLevel: "SS3" }));
  await page.goto("/quiz/mathematics/subject", SLOW);

  const sketch = page.locator(".bd-sketch-it");
  const next = page.getByRole("button", { name: "Next", exact: true });
  for (let i = 0; i < 12 && (await sketch.count()) === 0; i++) await next.click();
  const clock = await page.locator(".quiz-timer, [role=timer]").first().textContent();
  await sketch.click();
  await drawOn(page);
  // Letters and numbers belong to the board while it is open.
  await page.keyboard.press("b");
  await page.keyboard.press("1");
  await expect(page.locator("[aria-checked=true], .option.is-selected, .conf__chip.is-chosen")).toHaveCount(0);

  // Straight on, before the pause that autosave waits for, and straight back.
  await next.click();
  await expect(page.locator(".bd-pad")).toHaveCount(0);
  await page.getByRole("button", { name: "Previous" }).click();
  await expect(sketch).toHaveText(/Open your sketch|Sketch it/);
  await sketch.click();
  await strokes(page);
  // The clock keeps running with the sketch open: everything above can fit inside one second, so give it time to tick.
  await expect(page.locator(".quiz-timer, [role=timer]").first()).not.toHaveText(clock ?? "", { timeout: 5_000 });
});

test("a theory question about a construction opens the Board, keeps the method back and the answer safe", async ({ page, context }) => {
  test.setTimeout(TIME);
  await signUpSs3(page);
  await page.goto(`/ssce/mathematics/theory?q=${THEORY}`, SLOW);
  const answer = page.getByRole("textbox", { name: "Your answer" });
  await answer.fill("Put the compass on Y and draw an arc across both arms.");

  const opening = context.waitForEvent("page");
  await page.getByRole("link", { name: /Construct it yourself/ }).click();
  const board = await opening;
  await expect(board.getByRole("heading", { name: "Bisecting an angle" })).toBeVisible(SLOW);
  await expect(board.getByText("Your answer is safe in the other tab.")).toBeVisible();
  await expect(board.getByRole("button", { name: /first step/ })).toHaveCount(0);
  expect(await board.content()).not.toContain("draw an arc that crosses both arms");
  await board.close();

  await expect(answer).toHaveValue(/draw an arc across both arms/);
  await page.reload();
  await expect(answer).toHaveValue(/draw an arc across both arms/, SLOW);
  await page.getByRole("button", { name: /show the marking guide/ }).click();
  await expect(page.getByRole("heading", { name: "Mark your answer" })).toBeVisible(SLOW);
  await expect(page.getByRole("link", { name: /Construct it yourself/ })).not.toHaveAttribute("href", /answer=/);
});
