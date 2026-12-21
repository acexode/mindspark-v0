import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";

/**
 * Teach Me Back with no model at all: the offline Quick check marks the explanation against the lesson's key points.
 * The web server is started without OPENAI_API_KEY or CLOUD_AI_API_KEY (playwright.config.ts) and Ollama is not
 * expected to be running, so this is the path a student on a laptop with no internet takes. Navigation goes through
 * the Library, never a hardcoded subject URL.
 *
 * The pilot lessons are in Algebra, which opens once Number and Numeration is cleared (50% in its practice). Earning
 * that through the UI depends on luck, so the test credits it directly in the e2e server's profile file.
 */
const dataDir = process.env.E2E_DATA_DIR ?? "";
const FIRST_TOPIC = "sec.mathematics.number-and-numeration";

async function clearFirstTopic(page: Page) {
  const profileId = (await page.context().cookies()).find((c) => c.name === "mindspark-session")?.value ?? "";
  const file = path.join(dataDir, "profiles.json");
  expect(profileId && existsSync(file)).toBeTruthy();
  const profiles = JSON.parse(readFileSync(file, "utf-8")) as Record<string, { topicPracticeBest?: Record<string, number> }>;
  const profile = profiles[profileId];
  expect(profile).toBeTruthy();
  profile!.topicPracticeBest = { ...profile!.topicPracticeBest, [FIRST_TOPIC]: 60 };
  writeFileSync(file, JSON.stringify(profiles, null, 2));
}

const continueButton = (page: Page) => page.locator(".wizard__foot .btn--primary");

async function onboardWithMathematics(page: Page) {
  await page.goto("/onboarding?guest=1");
  await page.locator("#wz-name").fill("Tolu");
  await continueButton(page).click(); // level -> studies
  await continueButton(page).click(); // studies -> courses
  await page.locator(".course-option", { has: page.locator("strong", { hasText: /^Mathematics$/ }) }).first().click();
  await continueButton(page).click(); // courses -> goal
  await continueButton(page).click(); // goal -> saves the profile
  await expect(page.getByRole("heading", { name: "Online tutor" })).toBeVisible({ timeout: 45_000 });
  await continueButton(page).click(); // skip the optional tutor key
  await continueButton(page).click(); // all set -> start learning
  await page.waitForURL("**/home", { timeout: 45_000 });
}

/** Library -> Mathematics -> Algebra -> Linear Equations lesson. */
async function openLinearEquations(page: Page) {
  await page.getByLabel("Main").getByRole("link", { name: "Library" }).click();
  await page.locator(".library-card", { hasText: "Mathematics" }).first().click();
  await page.locator(".outline-row h2 a", { hasText: /^Algebra$/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Algebra" })).toBeVisible();
  const row = page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 2, name: "Linear Equations" }) });
  await row.getByRole("link", { name: "Learn" }).click();
  await expect(page.locator(".lesson-body")).toBeVisible();
}

/** Typing before hydration is lost, so keep filling until the button that needs the words is enabled. */
async function write(page: Page, label: string | RegExp, text: string, button: string) {
  await page.waitForLoadState("networkidle");
  await expect(async () => {
    await page.getByLabel(label).fill(text);
    await expect(page.getByRole("button", { name: button })).toBeEnabled({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await page.getByRole("button", { name: button }).click();
}

test("a student explains a lesson offline, sees coverage and answers the follow-up", async ({ page }) => {
  test.skip(!dataDir, "Needs E2E_DATA_DIR: the folder the e2e server stores its files in.");
  await onboardWithMathematics(page);
  await clearFirstTopic(page);
  await openLinearEquations(page);

  await page.getByRole("link", { name: /Teach it back/ }).click();
  await expect(page.getByText("Your turn to teach")).toBeVisible();

  // Four of the five key points; nothing about x on both sides.
  await write(
    page,
    "Your explanation",
    "To solve 3x + 5 = 20 you keep the equation balanced: whatever you do, you do to both sides. You use the inverse operation to undo each step, so subtract 5 first from both sides to get 3x = 15, then divide both sides by 3 so x is alone, x = 5. At the end you substitute x = 5 back into the equation to check that 15 + 5 = 20.",
    "Check my explanation",
  );

  await expect(page.getByText("Quick check").first()).toBeVisible({ timeout: 30_000 });
  const panel = page.getByRole("complementary", { name: "Your coverage" });
  await expect(panel.getByText(/4\s*of 5 explained/)).toBeVisible();

  // The follow-up asks about what was left out.
  await expect(page.getByText("One more question")).toBeVisible();
  await expect(page.getByText(/x appears on both sides/)).toBeVisible();
  await write(page, "Your answer to the follow-up question", "I would collect the x terms on one side and the plain numbers on the other side.", "Add to my explanation");

  await expect(page.getByText("Updated")).toBeVisible({ timeout: 30_000 });
  await expect(panel.getByText(/5\s*of 5 explained/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Explain it again" }).last()).toBeVisible();
});
