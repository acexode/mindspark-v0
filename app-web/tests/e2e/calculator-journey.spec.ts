import { expect, test, type Page } from "@playwright/test";

/**
 * The calculator beside a question: typing goes to it and never to the page, its sums stay for the next question, and an
 * exam paper gives the one the real exam allows. Set SHOTS to a folder to save pictures.
 */
const SLOW = { timeout: 120_000 };
const panel = (page: Page) => page.getByRole("complementary", { name: "Calculator" });
const open = (page: Page) => page.getByRole("button", { name: "Calculator", exact: true });
const shoot = async (page: Page, name: string) => {
  if (!process.env.SHOTS) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};
const mode = async (page: Page, name: string) => {
  await panel(page).getByRole("button", { name: "Change the mode" }).click();
  await panel(page).getByRole("navigation").getByRole("button", { name, exact: true }).click();
};

async function signUpSs3(page: Page) {
  await page.goto("/signup", SLOW);
  await page.getByLabel("Your name").fill("Tolu Exam");
  await page.getByLabel("Email").fill(`calc-${Date.now()}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill("Local-e2e-only-1");
  await page.getByText("Secondary school student").click();
  await page.getByText(/I agree to use Mindspark/).click();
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

test("the calculator works beside a quiz and on a WAEC paper", async ({ page }) => {
  test.setTimeout(5 * 60_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await signUpSs3(page);

  await page.goto("/quiz/mathematics/subject", SLOW);
  const next = page.getByRole("button", { name: "Next", exact: true });
  await expect(next).toBeVisible(SLOW);
  for (let i = 0; i < 12 && (await open(page).count()) === 0; i++) await next.click();
  await open(page).click();
  await expect(panel(page)).toBeFocused(SLOW);
  await page.keyboard.type("sin30");
  await page.keyboard.press("Enter");
  await expect(panel(page).getByRole("status")).toHaveText(/equals 0\.5$/);
  await shoot(page, "quiz");
  await expect(page.locator(".option.is-selected")).toHaveCount(0);
  await next.click();
  await mode(page, "Graphing");
  await page.keyboard.type("x^2-9");
  await page.keyboard.press("Enter");
  await expect(panel(page).getByRole("img", { name: /Crosses the x-axis at −3, 3/ })).toBeVisible();
  await panel(page).getByRole("button", { name: "Fill the screen" }).click();
  await shoot(page, "graph");
  await page.keyboard.press("Escape");
  await mode(page, "Scientific");
  await expect(panel(page).getByRole("status")).toHaveText(/equals 0\.5$/);
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await shoot(page, "dark");
  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
  await page.setViewportSize({ width: 390, height: 780 });
  await shoot(page, "phone");
  await page.setViewportSize({ width: 1366, height: 768 });

  await page.goto("/ssce", SLOW);
  await page.locator(".ssce-subject", { hasText: "Physics" }).click();
  await page.getByRole("button", { name: "Start the objective paper" }).click();
  await page.waitForURL("**/ssce/mock/**", SLOW);
  await open(page).click();
  await expect(panel(page)).toBeFocused(SLOW);
  await page.keyboard.type("2^10");
  await page.keyboard.press("Enter");
  await expect(panel(page).getByRole("status")).toHaveText(/equals 1,?024$/);
  const box = (await panel(page).boundingBox())!;
  const list = (await page.locator(".exam__aside").boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(list.x);
  await shoot(page, "exam");
  await panel(page).getByRole("button", { name: "Change the mode" }).click();
  await expect(panel(page).getByRole("navigation").getByRole("button")).toHaveText(["Standard", "Scientific"]);
});
