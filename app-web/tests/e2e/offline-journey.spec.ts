import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import type { OfflinePack } from "@/lib/domain/offline/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { onboardGuest } from "./helpers/guest";
import { WeakConnection } from "./helpers/weak-connection";

/**
 * Offline study as a student does it, with nothing but the screens: save a topic, lose the connection, read, practise
 * to the end, come back and see it counted. What is underneath has its own tests (offline-engine.spec.ts). Needs the
 * real build: E2E_BUILT=1 after `npm run build`.
 */
test.skip(!process.env.E2E_BUILT && !process.env.E2E_BASE_URL, "needs the real build");

const SERVER = new URL(process.env.E2E_BASE_URL ?? `http://127.0.0.1:${process.env.E2E_PORT ?? "3100"}`);
const ROAD_PORT = Number(SERVER.port) + 91;
test.use({ baseURL: `http://127.0.0.1:${ROAD_PORT}` });

/** Now and then the card asks how sure they are, and the rating hands the answer in. */
const CHECK = /check (your )?answer$/i;

let road: WeakConnection;
test.beforeEach(async () => {
  road = new WeakConnection(SERVER, ROAD_PORT);
  await road.open();
});
test.afterEach(() => road.cut().catch(() => {}));

const profileOf = (id: string) => (JSON.parse(readFileSync(path.join(process.env.E2E_DATA_DIR ?? "", "profiles.json"), "utf-8")) as Record<string, StudentProfile>)[id]!;
const answered = (id: string) => Object.values(profileOf(id).activity).reduce((sum, day) => sum + day.answered, 0);

/** Answers the question on screen from the topic's own key. */
async function answerRight(page: Page, pack: OfflinePack): Promise<void> {
  const card = page.locator(".practice-session .question-card");
  const id = await card.getAttribute("data-question-id");
  const asked = pack.questions.find((entry) => entry.id === id)!;
  if (asked.options) await card.locator(`[data-option-id="${asked.correctOptionId}"]`).click();
  else await card.locator("input").fill(String(asked.correctValue));
  await card.getByRole("button", { name: CHECK }).first().click();
}

test("a topic is saved, studied with no connection, and counted afterwards", async ({ page }) => {
  const id = await onboardGuest(page, "Mathematics", "Ada");
  await page.goto("/library/mathematics");
  await page.locator(".outline-row h2 a").first().click();
  await page.waitForURL("**/library/mathematics/*");
  await expect(page.getByRole("link", { name: "Revision card" })).toBeVisible();
  const topic = (await page.locator("h1").textContent())!.trim();

  // Saving, and the mark that says so.
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(page.locator(".ofl-save__done", { hasText: "Saved on this laptop" })).toBeVisible();
  // Nothing else is waited for: once it says "Saved", it must open.
  const address = new URL(page.url()).pathname;
  const pack = (await page.evaluate(async (topicSlug) => {
    const listing = await (await fetch("/api/v1/offline/packs?subject=mathematics")).json();
    const entry = listing.packs.find((one: { id: string }) => one.id.endsWith(`.${topicSlug}`));
    return (await fetch(`/api/v1/offline/packs/${entry.id}`)).json();
  }, address.split("/").pop()!)) as OfflinePack;
  const before = answered(id);

  // No connection: the same address opens, with what is saved.
  await road.cut();
  await page.goto(address);
  await expect(page.getByText("No connection", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: topic })).toBeFocused();

  // Reading.
  await page.getByRole("link", { name: "Start reading" }).click();
  await expect(page.locator(".lesson-body")).toBeVisible();
  expect(new URL(page.url()).pathname).toMatch(/^\/learn\/mathematics\//);
  await page.goBack();

  await page.getByRole("link", { name: "Practise this topic" }).click();
  await expect(page.getByText(/^Question 1 of/)).toBeVisible();

  // To the end, with the calculator out once: it has nothing to fetch.
  const total = Number(/of (\d+)/.exec((await page.locator(".practice-counter").textContent())!)![1]);
  for (let n = 1; n <= total; n += 1) {
    await answerRight(page, pack);
    const open = page.getByRole("button", { name: "Calculator", exact: true });
    if (n === 1 && (await open.count())) {
      await open.click();
      await expect(page.getByText("Your sums will be listed here.")).toBeVisible();
      await page.keyboard.press("Escape");
    }
    await page.getByRole("button", { name: n === total ? "Finish session" : "Next question" }).click();
  }
  await expect(page.getByText(`${total}/${total}`)).toBeVisible();
  await expect(page.getByText(/They are added to your progress when you are back online/)).toBeVisible();
  expect(answered(id)).toBe(before);

  // Somewhere that needs a connection says so, and offers what is here.
  await page.goto("/tutor");
  await expect(page.getByRole("heading", { level: 1, name: "The tutor needs a connection" })).toBeVisible();
  await expect(page.getByText(/things you did are kept on this laptop/)).toBeVisible();

  // Back online: it goes by itself, says so once, and offers the page that was wanted.
  await road.open();
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText(new RegExp(`^${total} answers`))).toBeVisible();
  await expect.poll(() => answered(id)).toBe(before + total);
  await page.getByRole("link", { name: "Open the full page" }).click();
  await expect(page.locator(".sidebar")).toBeVisible();

  // And it can be taken off again.
  await page.goto("/saved");
  await page.getByRole("button", { name: `Remove ${topic}` }).or(page.getByRole("button", { name: "Remove" })).first().click();
  await expect(page.getByRole("heading", { name: "How to save a topic" })).toBeVisible();
});

test("an answer given as the connection drops stays on the page", async ({ page }) => {
  const id = await onboardGuest(page, "Mathematics", "Bola");
  await page.goto("/practice/mathematics/number-and-numeration?subtopic=number-bases");
  const card = page.locator(".question-card");
  await card.locator(".option, input").first().click();
  if (await card.locator("input").count()) await card.locator("input").fill("3");
  const before = answered(id);

  await road.cut();
  await card.getByRole("button", { name: CHECK }).first().click();
  await expect(card.getByRole("alert")).toContainText("No connection. Your answer is still here.");

  await road.open();
  await card.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("button", { name: "Next question" })).toBeVisible();
  await expect.poll(() => answered(id)).toBe(before + 1);
});
