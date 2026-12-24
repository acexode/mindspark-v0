import { expect, test, type Page } from "@playwright/test";
import { editProfile, onboardGuest } from "./helpers/guest";

/**
 * The calculator beside a question: typing goes to it and never to the page's own shortcuts, its sums stay for the next
 * question, and it and the drawing board take turns at the side. An exam paper gives the calculator the real one allows.
 */
const TIME = Number(process.env.E2E_TEST_MS ?? 600_000);
const SLOW = { timeout: 120_000 };
const panel = (page: Page) => page.getByRole("complementary", { name: "Calculator" });
const open = (page: Page) => page.getByRole("button", { name: "Calculator", exact: true });

async function signUpSs3(page: Page) {
  await page.goto("/signup", SLOW);
  await page.getByText("Secondary school student").click();
  await page.getByLabel("Your name").fill("Tolu Exam");
  await page.getByLabel("Choose a username").fill(`calc_${Date.now()}`);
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

test("the calculator works beside a quiz and never answers it", async ({ page }) => {
  test.setTimeout(TIME);
  const id = await onboardGuest(page);
  editProfile(id, (p) => Object.assign(p, { classLevel: "SS3" }));
  await page.goto("/quiz/mathematics/subject", SLOW);
  const next = page.getByRole("button", { name: "Next", exact: true });
  for (let i = 0; i < 12 && (await open(page).count()) === 0; i++) await next.click();
  await open(page).click();
  await expect(panel(page)).toBeFocused(SLOW);

  await page.keyboard.type("sin30");
  await page.keyboard.press("Enter");
  await expect(panel(page).getByRole("status")).toHaveText(/equals 0\.5$/);

  // Away from the panel the numbers still go to the sum, not to "how sure are you".
  await page.locator("h1").first().click();
  await page.keyboard.type("123");
  await expect(panel(page).getByRole("img", { name: /123|1 2 3/ })).toBeVisible();
  await expect(page.locator(".option.is-selected, .conf__chip.is-chosen")).toHaveCount(0);

  // It is still there, with its sums, on the next question.
  await next.click();
  await expect(panel(page).getByRole("button", { name: /^Use the answer 0\.5/ })).toBeVisible();

  // Another mode, and back: the sums are still there.
  const mode = async (name: string) => {
    await panel(page).getByRole("button", { name: "Change the mode" }).click();
    await panel(page).getByRole("navigation").getByRole("button", { name, exact: true }).click();
  };
  await mode("Graphing");
  await page.keyboard.type("x^2-9");
  await page.keyboard.press("Enter");
  await expect(panel(page).getByRole("img", { name: /Crosses the x-axis at −3, 3/ })).toBeVisible();
  await panel(page).getByRole("button", { name: "Fill the screen" }).click();
  expect((await panel(page).boundingBox())!.width).toBeGreaterThan(900);
  await page.keyboard.press("Escape");
  // Two inequalities at once, typed with the signs on the keyboard, and then a circle on the calculator's own keys.
  await page.keyboard.press("Delete");
  await page.keyboard.type("y<2x+1");
  await panel(page).getByRole("button", { name: "Type the second graph" }).click();
  await page.keyboard.type("x+y<=6");
  await page.keyboard.press("Enter");
  await expect(panel(page).getByRole("img", { name: /The shaded part makes both true.*Corner of the region \(1\.67, 4\.33\)/ })).toBeVisible();
  await panel(page).getByRole("button", { name: "What I don't want" }).click();
  await expect(panel(page).getByText("The part left clear makes both true.")).toBeVisible();
  await page.keyboard.press("Delete");
  await panel(page).getByRole("button", { name: "Type the first graph" }).click();
  await page.keyboard.press("Delete");
  for (const key of ["x", "squared", "plus", "y", "squared", "is equal to", "2", "5"]) await panel(page).getByRole("button", { name: key, exact: true }).click();
  await expect(panel(page).getByRole("img", { name: /Circle, centre \(0, 0\), radius 5/ })).toBeVisible();
  await mode("Scientific");
  await expect(panel(page).getByRole("button", { name: /^Use the answer 0\.5/ })).toBeVisible();

  // A sketch takes its place.
  const sketch = page.locator(".bd-sketch-it");
  for (let i = 0; i < 12 && (await sketch.count()) === 0; i++) await next.click();
  await sketch.click();
  await expect(page.locator(".bd-pad")).toBeVisible(SLOW);
  await expect(panel(page)).toHaveCount(0);
});

test("a WAEC paper gives a scientific calculator and a UTME mock the simple one", async ({ page }) => {
  test.setTimeout(TIME);
  await signUpSs3(page);
  await page.goto("/ssce", SLOW);
  await page.locator(".ssce-subject", { hasText: "Physics" }).click();
  await page.getByRole("button", { name: "Start the objective paper" }).click();
  await page.waitForURL("**/ssce/mock/**", SLOW);
  await expect(page.locator(".exam__clock")).toBeVisible(SLOW);
  await open(page).click();
  await expect(panel(page)).toBeFocused(SLOW);
  await page.keyboard.type("2^10");
  await page.keyboard.press("Enter");
  await expect(panel(page).getByRole("status")).toHaveText(/equals 1,?024$/);
  // Only what the exam hall allows: no graphs, no converters.
  await panel(page).getByRole("button", { name: "Change the mode" }).click();
  await expect(panel(page).getByRole("navigation").getByRole("button")).toHaveText(["Standard", "Scientific"]);
  await page.keyboard.press("Escape");
  // On a laptop it leaves the list of questions in sight.
  await page.setViewportSize({ width: 1366, height: 768 });
  const calculator = (await panel(page).boundingBox())!;
  const list = (await page.locator(".exam__aside").boundingBox())!;
  expect(calculator.x + calculator.width).toBeLessThanOrEqual(list.x);
  await panel(page).getByRole("button", { name: "Put the calculator away" }).click();
  // The answer keys are the paper's again.
  await page.keyboard.press("b");
  await expect(page.locator(".exam__tab")).toContainText("1/50");

  await page.goto("/utme/setup", SLOW);
  await page.locator(".course-tile").first().click();
  await page.locator("form, .page").locator(".btn--primary.btn--block").click();
  await page.waitForURL((url) => url.pathname === "/utme", SLOW);
  await page.goto("/utme/mock", SLOW);
  await page.getByRole("button", { name: "Start", exact: true }).first().click();
  await page.waitForURL("**/utme/mock/**", SLOW);
  await open(page).click();
  await expect(page.locator(".calc")).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
});
