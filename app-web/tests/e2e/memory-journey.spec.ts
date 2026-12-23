import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";
import { onboardGuest, setMastery } from "./helpers/guest";

/**
 * Learning memory end to end (plan §12, round 8): a student back after five days is greeted on Home with last
 * session's subtopic, sees on Profile → What Mindspark remembers what it found hard and what helped, removes one
 * fact for good, then forgets everything, and their marks are left alone.
 *
 * The history is written straight into the e2e server's evidence log, dated days ago: the test clock.
 */
const SUB = "sec.mathematics.algebra.linear-equations";
const q = (n: number) => `${SUB}.q${String(n).padStart(3, "0")}`;
const daysAgo = (days: number, hour: number) => {
  // The day in Lagos (UTC + 1), as the app counts it: from midnight to 1 am the UTC date is still yesterday's.
  const d = new Date(Date.now() + 3_600_000 - days * 86_400_000);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};

function writeHistory(profileId: string) {
  const dir = path.join(process.env.E2E_DATA_DIR ?? "", "evidence");
  mkdirSync(dir, { recursive: true });
  const events = [
    // Six days ago: the tutor walked through a worked example, and the next answer was right.
    { k: "tutor", at: daysAgo(6, 9), sub: SUB, mode: "worked-example" },
    { k: "answer", at: daysAgo(6, 10), q: q(7), sub: SUB, ok: true, src: "practice" },
    // Five days ago: six answers, four wrong, the last two among them.
    ...[true, false, false, true, false, false].map((ok, i) => ({ k: "answer", at: daysAgo(5, 10 + i), q: q(i + 1), sub: SUB, ok, src: "practice" })),
  ];
  writeFileSync(path.join(dir, `${profileId}.jsonl`), events.map((e) => JSON.stringify(e)).join("\n") + "\n");
}

test("memory greets a returning student, shows its facts, and forgets on request", async ({ page }) => {
  test.setTimeout(600_000);
  const profileId = await onboardGuest(page);
  writeHistory(profileId);
  setMastery(profileId, [[SUB, 34, 7]]);

  await page.goto("/home");
  const welcome = page.getByRole("region", { name: /Last time, 5 days ago, you worked on Linear Equations/ });
  await expect(welcome).toBeVisible({ timeout: 240_000 });
  await expect(welcome).toContainText("What tripped you up: some of the questions.");

  await welcome.getByRole("link", { name: "what Mindspark remembers" }).click();
  await page.waitForURL("**/profile/memory", { timeout: 240_000 });
  await expect(page.getByRole("heading", { level: 1, name: "What Mindspark remembers" })).toBeVisible();
  const trouble = page.getByText("Linear Equations is giving you trouble.");
  const helped = page.getByText("Going through a worked example helped with Linear Equations.");
  await expect(trouble).toBeVisible();
  await expect(page.getByText("4 of your last 6 answers here were wrong", { exact: false })).toBeVisible();
  await expect(helped).toBeVisible();
  await expect(page.getByText("You worked on Linear Equations.")).toBeVisible();

  // Remove one fact: it goes at once, and stays gone after a reload while the others stay.
  await page.getByRole("button", { name: "Remove: Linear Equations is giving you trouble." }).click();
  await expect(page.getByText("Removed. Mindspark will not bring it back.")).toBeVisible();
  await page.reload();
  await expect(helped).toBeVisible({ timeout: 240_000 });
  await expect(trouble).toHaveCount(0);

  // Forget everything, behind a confirm step.
  await page.getByRole("button", { name: "Forget everything" }).click();
  const dialog = page.getByRole("dialog", { name: "Forget everything Mindspark remembers?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Yes, forget everything" }).click();
  await expect(dialog).toBeHidden({ timeout: 240_000 });
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "What Mindspark remembers" })).toBeVisible({ timeout: 240_000 });
  await expect(helped).toHaveCount(0);
  await expect(page.getByText("You worked on Linear Equations.")).toHaveCount(0);

  // Home no longer greets them with last time; their marks are untouched.
  await page.goto("/home");
  await expect(page.locator(".home, main").first()).toBeVisible({ timeout: 240_000 });
  await expect(page.getByText(/Last time, .* you worked on Linear Equations/)).toHaveCount(0);
  const profiles = JSON.parse(readFileSync(path.join(process.env.E2E_DATA_DIR ?? "", "profiles.json"), "utf-8")) as Record<string, { mastery: Record<string, { score: number }> }>;
  expect(profiles[profileId]!.mastery[SUB]!.score).toBe(34);
});
