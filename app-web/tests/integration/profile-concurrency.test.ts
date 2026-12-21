// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearTestCookies } from "@/tests/helpers/cookie-jar";
import { STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});

const { getContentIndex } = await import("@/lib/content/loader");
const { DEFAULT_STUDENT_PROFILE } = await import("@/lib/domain/student/types");
const { readProfile, writeProfile } = await import("@/lib/server/profile/store");
const { submitAnswer } = await import("@/features/learning/server/answer-actions");

// Building the content index the first time takes seconds on a busy laptop; the answers themselves are quick.
vi.setConfig({ testTimeout: 60_000 });

/** Thirty auto-marked questions, spread over a few subtopics, so mastery changes for several at once. */
function questions(n: number) {
  return [...getContentIndex().questionById.values()].filter((q) => q.type === "mcq" && q.correctOptionId).slice(0, n);
}

describe.each(STORE_MODES)("answers recorded at the same moment (%s)", (mode) => {
  useStoreMode(mode);
  beforeEach(clearTestCookies);

  it("counts all 30: answered ids, XP and mastery evidence", async () => {
    await writeProfile({ ...DEFAULT_STUDENT_PROFILE, preferredName: "Tolu", onboarded: true });
    const batch = questions(30);
    expect(batch).toHaveLength(30);

    const results = await Promise.all(batch.map((q) => submitAnswer(q.id, { optionId: q.correctOptionId! })));
    const xp = results.reduce((sum, r) => sum + ("xpAwarded" in r ? r.xpAwarded : 0), 0);

    const profile = await readProfile();
    const answered = Object.values(profile?.answeredQuestionIds ?? {}).flat();
    expect(new Set(answered)).toEqual(new Set(batch.map((q) => q.id)));
    expect(profile?.xp).toBe(xp);
    const evidence = Object.values(profile?.mastery ?? {}).reduce((sum, r) => sum + r.evidenceCount, 0);
    expect(evidence).toBe(30);
  });
});
