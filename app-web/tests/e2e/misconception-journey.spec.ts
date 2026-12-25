import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";

/**
 * Misconception detection end to end (plan 3.2, "Done when"): a student who keeps squaring a bracket term by term is
 * suspected, checked, confirmed, guided through the fix, followed up and resolved.
 *
 * The mistakes come from real answers in the notebook review (the two trigger questions are put in the notebook
 * directly, so the test does not depend on which questions a random practice set draws). Time is moved by shifting
 * the pattern's stored dates back in the e2e server's profile file: the test clock. Option ids are read from the
 * content files, as a teacher would know them; the page shuffles options, and each button carries its id.
 */
const dataDir = process.env.E2E_DATA_DIR ?? "";
const MC = "sec.mathematics.mc.square-of-sum-as-sum-of-squares";
const TOPICS = path.join(process.cwd(), "content/subjects/mathematics/topics");
/** Surds, then the junior work on the same mistake that fills in when surds runs out of fresh questions. */
const BANKS = ["indices-and-logarithms/surds", "jss-algebra/expanding-and-factorising"].map((file) => path.join(TOPICS, `${file}.questions.json`));

type Q = { id: string; correctOptionId?: string; optionMisconceptions?: Record<string, string> };
const bank = (): Q[] => BANKS.flatMap((file) => (JSON.parse(readFileSync(file, "utf-8")) as { questions: Q[] }).questions);
const byId = (id: string) => bank().find((q) => q.id === id)!;
/** The wrong option that maps to the misconception: answering with it is "the bracket mistake". */
const mistakeOption = (id: string) => Object.entries(byId(id).optionMisconceptions ?? {}).find(([, m]) => m === MC)![0];
const TRIGGERS = ["sec.mathematics.indices-and-logarithms.surds.q008", "sec.mathematics.indices-and-logarithms.surds.q052"];

type Profile = Record<string, unknown> & { misconceptions?: Record<string, Record<string, unknown>>; mistakes?: unknown };

function editProfile(profileId: string, change: (profile: Profile) => void) {
  const file = path.join(dataDir, "profiles.json");
  expect(existsSync(file)).toBeTruthy();
  const profiles = JSON.parse(readFileSync(file, "utf-8")) as Record<string, Profile>;
  change(profiles[profileId]!);
  writeFileSync(file, JSON.stringify(profiles, null, 2));
}

const shiftDay = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** The test clock: everything the pattern remembers happened `days` earlier. */
function moveBack(profileId: string, days: number) {
  editProfile(profileId, (profile) => {
    const state = profile.misconceptions![MC]!;
    for (const key of ["since", "nextCheckOn", "lastFollowUpOn", "guidedOn", "snoozedUntil"]) {
      if (typeof state[key] === "string") state[key] = shiftDay(state[key] as string, -days);
    }
  });
}

const continueButton = (page: Page) => page.locator(".wizard__foot .btn--primary");

async function onboardWithMathematics(page: Page) {
  await page.goto("/onboarding?guest=1");
  await page.locator("#wz-name").fill("Ada");
  await continueButton(page).click();
  await continueButton(page).click();
  await page.locator(".course-option", { has: page.locator("strong", { hasText: /^Mathematics$/ }) }).first().click();
  await continueButton(page).click();
  await continueButton(page).click();
  await expect(page.getByRole("heading", { name: "Online tutor" })).toBeVisible({ timeout: 90_000 });
  await continueButton(page).click();
  await continueButton(page).click();
  await page.waitForURL("**/home", { timeout: 90_000 });
}

/** Picks an option by its id and submits, through the confidence chips when the card asks. */
async function answer(page: Page, optionId: string) {
  const card = page.locator(".question-card").last();
  await expect(async () => {
    await card.locator(`[data-option-id="${optionId}"]`).click();
    await expect(card.locator(`[data-option-id="${optionId}"]`)).toHaveAttribute("aria-checked", "true", { timeout: 1000 });
  }).toPass({ timeout: 60_000 });
  const check = card.getByRole("button", { name: "Check answer" });
  if (await check.isVisible()) await check.click();
  else await card.getByRole("button", { name: /^Fairly sure/ }).click();
  await expect(card.locator(".feedback")).toBeVisible({ timeout: 90_000 });
}

/** The id of the question on screen (each card carries it, like each option carries its own). */
async function currentQuestionId(page: Page): Promise<string> {
  return (await page.locator(".question-card").last().getAttribute("data-question-id")) ?? "";
}

test("a repeated bracket mistake is suspected, checked, confirmed, fixed, followed up and resolved", async ({ page }) => {
  test.skip(!dataDir, "Needs E2E_DATA_DIR: the folder the e2e server stores its files in.");
  test.setTimeout(900_000);
  await onboardWithMathematics(page);
  const profileId = (await page.context().cookies()).find((c) => c.name === "mindspark-session")?.value ?? "";
  expect(profileId).toBeTruthy();

  // 1. Two different questions answered the bracket way (in the notebook review).
  const today = new Date().toISOString().slice(0, 10);
  editProfile(profileId, (profile) => {
    profile.mistakes = { cleared: 0, items: TRIGGERS.map((questionId) => ({ questionId, addedOn: today, dueOn: today, rightInARow: 0, misses: 1 })) };
  });
  await page.goto("/mistakes/review");
  for (const i of TRIGGERS.keys()) {
    const shown = await currentQuestionId(page);
    expect(TRIGGERS).toContain(shown);
    await answer(page, mistakeOption(shown));
    await page.getByRole("button", { name: i === TRIGGERS.length - 1 ? /Finish review/ : /Next mistake/ }).click();
  }

  // 2. Suspected: the calm card at the end of the session, never mid-question.
  await expect(page.getByRole("heading", { name: "We may have spotted a pattern" })).toBeVisible({ timeout: 90_000 });
  await page.getByRole("link", { name: /Check now/ }).click();

  // 3. The check: every probe answered the bracket way.
  await page.getByRole("button", { name: /Start the check/ }).click();
  await expect(page.locator(".pt-quick .question-card")).toBeVisible({ timeout: 90_000 });
  for (;;) {
    const id = await currentQuestionId(page);
    expect(id).toBeTruthy();
    expect(TRIGGERS).not.toContain(id);
    await answer(page, mistakeOption(id));
    const next = page.getByRole("button", { name: /Next question|See what we found/ });
    const label = await next.innerText();
    await next.click();
    if (/See what we found/.test(label)) break;
  }
  await expect(page.getByRole("heading", { name: "It is a pattern, and it is fixable." })).toBeVisible();

  // 4. Guided: the fix-it pathway, then its three questions.
  await page.getByRole("link", { name: /Start the fix/ }).click();
  await expect(page.getByRole("heading", { name: /The right way, from the lesson/ })).toBeVisible({ timeout: 90_000 });
  await expect(page.getByRole("heading", { name: /Ask the tutor about it/ })).toBeVisible();
  for (let i = 0; i < 3; i++) {
    const card = page.locator(".pt-fix-questions .question-card");
    const first = card.locator("[data-option-id]").first();
    await answer(page, (await first.getAttribute("data-option-id"))!);
    await page.getByRole("button", { name: i === 2 ? "Finish the fix" : "Next question" }).click();
  }
  await expect(page.getByText(/A one-question follow-up is due on/)).toBeVisible({ timeout: 90_000 });

  // 5. Three days later: Home offers the follow-up; it goes right.
  moveBack(profileId, 3);
  await page.goto("/home");
  // By its own address: a click that lands while the page is still waking up can be lost.
  await page.goto((await page.getByRole("link", { name: /Follow-up due today/ }).getAttribute("href"))!);
  await expect(page.locator(".pt-quick .question-card")).toBeVisible({ timeout: 90_000 });
  let id = await currentQuestionId(page);
  await answer(page, byId(id).correctOptionId!);
  await page.getByRole("button", { name: "See what we found" }).click();
  await expect(page.getByRole("heading", { name: "Right. That is one of two." })).toBeVisible();

  // 6. Seven days after that, through the planner's sibling entry point (the pattern page): right again, resolved.
  moveBack(profileId, 7);
  await page.goto(`/mistakes/patterns/${MC}`);
  // Follow the link's own href: a click that lands while the dev server is still hydrating the page can be lost.
  const followUp = page.getByRole("link", { name: /Answer one question/ });
  await expect(followUp).toHaveAttribute("href", `/mistakes/patterns/${MC}/check`);
  await page.goto((await followUp.getAttribute("href"))!);
  await expect(page.locator(".pt-quick .question-card")).toBeVisible({ timeout: 90_000 });
  id = await currentQuestionId(page);
  await answer(page, byId(id).correctOptionId!);
  await page.getByRole("button", { name: "See what we found" }).click();
  await expect(page.getByRole("heading", { name: "Put right. This one is behind you." })).toBeVisible();

  // 7. The Patterns tab keeps it as encouragement.
  await page.goto("/mistakes/patterns");
  await expect(page.getByRole("heading", { name: "Put right", exact: true })).toBeVisible();
  await expect(page.locator(".pt-row", { hasText: "Squaring a sum term by term" })).toBeVisible();
});
