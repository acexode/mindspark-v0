import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";

/**
 * Shared steps for journeys that start as a guest and then set up state a fresh guest cannot reach quickly, by
 * editing the e2e server's profile file (E2E_DATA_DIR, set by playwright.config.ts): the test's way of saying
 * "this student has already answered a few dozen questions".
 */
export type Profile = Record<string, unknown>;

export function editProfile(profileId: string, change: (profile: Profile) => void): void {
  const file = path.join(process.env.E2E_DATA_DIR ?? "", "profiles.json");
  expect(existsSync(file)).toBeTruthy();
  const profiles = JSON.parse(readFileSync(file, "utf-8")) as Record<string, Profile>;
  change(profiles[profileId]!);
  writeFileSync(file, JSON.stringify(profiles, null, 2));
}

/** Onboards a guest taking one subject and returns the profile id (the guest's session cookie). */
export async function onboardGuest(page: Page, subject = "Mathematics", name = "Ada"): Promise<string> {
  const next = () => page.locator(".wizard__foot .btn--primary");
  await page.goto("/onboarding?guest=1");
  await page.locator("#wz-name").fill(name);
  await next().click();
  await next().click();
  await page.locator(".course-option", { has: page.locator("strong", { hasText: new RegExp(`^${subject}$`) }) }).first().click();
  await next().click();
  await next().click();
  await expect(page.getByRole("heading", { name: "Online tutor" })).toBeVisible({ timeout: 240_000 });
  await next().click();
  await next().click();
  await page.waitForURL("**/home", { timeout: 240_000 });
  const cookie = (await page.context().cookies()).find((c) => c.name === "mindspark-session");
  expect(cookie?.value).toBeTruthy();
  return cookie!.value;
}

/** A mastery record as the server writes one. */
export function masteryRecord(subtopicId: string, score: number, evidenceCount: number, day = "2026-12-20") {
  const state = score >= 90 ? "mastered" : score >= 70 ? "proficient" : score >= 40 ? "developing" : "exploring";
  return { subtopicId, score, evidenceCount, state, lastPractisedAt: `${day}T10:00:00.000Z` };
}

/** Sets mastery (and marks each subtopic visited), keeping what is there. */
export function setMastery(profileId: string, records: Array<[string, number, number]>): void {
  editProfile(profileId, (profile) => {
    const mastery = { ...((profile.mastery as Record<string, unknown>) ?? {}) };
    const visited = { ...((profile.visitedSubtopicIds as Record<string, string>) ?? {}) };
    for (const [id, score, count] of records) {
      mastery[id] = masteryRecord(id, score, count);
      visited[id] = "2026-12-20";
    }
    profile.mastery = mastery;
    profile.visitedSubtopicIds = visited;
  });
}
