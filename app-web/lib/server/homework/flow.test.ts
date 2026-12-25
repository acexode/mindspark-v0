// @vitest-environment node
import { MockLanguageModelV1 } from "ai/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TutorProvider } from "@/lib/server/ai/providers";
import { newProfileId, STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/profile/tutor-key-store", () => ({ getTutorKey: async () => null }));
vi.mock("@/lib/server/ai/usage/meter", () => ({ meter: async () => ({ providers: [], limited: null }) }));

const { readTyped } = await import("./read");
const { startSession, confirmSession, recordBankAnswer, chooseSubtopic, skipCheck } = await import("./session");
const { requestHelp, reviewAttempt } = await import("./help");
const { deleteHomework, getHomework, listHomework, clearHomeworkFor } = await import("./store");
const { buildSessionView } = await import("./view");

/** A model that answers each kind of request the way a good one would, with the help reply chosen by the test. */
function scripted(helpReply: () => string, calls: string[] = []): TutorProvider {
  const model = new MockLanguageModelV1({
    doGenerate: async ({ prompt }) => {
      const system = prompt.filter((m) => m.role === "system").map((m) => String(m.content)).join("\n");
      const user = JSON.stringify(prompt.filter((m) => m.role === "user"));
      let text: string;
      if (system.includes("match each of a student's homework questions")) {
        calls.push("map");
        // The first candidate for each question (the word ranking's best).
        const firsts = [...user.matchAll(/Candidates:\\n {2}- ([a-z0-9.-]+):/g)].map((m) => m[1]);
        text = JSON.stringify({ picks: firsts.map((id, i) => ({ question: i + 1, subtopic: id })) });
      } else if (system.includes("never gives the answer away")) {
        calls.push("solve");
        text = user.includes("2x + 3 = 13") ? '{"finalAnswer":"x = 5","values":[5],"option":null,"keyPhrases":[]}' : '{"finalAnswer":"x = 2, y = 3","values":[2,3],"option":null,"keyPhrases":[]}';
      } else {
        calls.push("help");
        text = helpReply();
      }
      return { text, finishReason: "stop", usage: { promptTokens: 1, completionTokens: 1 }, rawCall: { rawPrompt: null, rawSettings: {} } };
    },
  });
  return { name: "ai", modelId: "fake", model, timeoutMs: 5000 };
}

const PROFILE = {
  selectedSubjectIds: ["sec.mathematics"],
  educationLevel: "secondary" as const,
  classLevel: "SS2", ageBand: "14-16" as const,
  mastery: {},
  answeredQuestionIds: {},
};
const SHEET = "1. Solve $2x + 3 = 13$.\n2. Solve the simultaneous equations $2x + y = 7$ and $x - y = -1$.";

beforeEach(() => vi.spyOn(console, "warn").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe.each(STORE_MODES)("the homework flow (%s)", (mode) => {
  useStoreMode(mode);

  async function confirmed(provider: TutorProvider) {
    const profileId = newProfileId();
    const started = await startSession(profileId, readTyped(SHEET));
    expect(started.stage).toBe("confirm");
    const result = await confirmSession(profileId, started.id, started.items.map((i) => ({ text: i.text, label: i.label })), PROFILE, { providers: [provider] });
    if (!result.ok) throw new Error(result.message);
    return { profileId, session: result.session };
  }

  // The first test builds the content index and the word lists, which takes a few seconds on a cold start.
  it("reads, confirms and maps each question, choosing a check and practice from the bank", { timeout: 30_000 }, async () => {
    const { session } = await confirmed(scripted(() => ""));
    expect(session.stage).toBe("working");
    expect(session.items.map((i) => i.mapping?.subtopicId)).toEqual(["sec.mathematics.algebra.linear-equations", "sec.mathematics.algebra.simultaneous-equations"]);
    expect(session.items[0]!.mapping?.by).toBe("model");
    // Untested subtopic: two quick check questions first, then practice that does not repeat them.
    const first = session.items[0]!;
    expect(first.check?.questionIds).toHaveLength(2);
    expect(first.practice?.questionIds.length).toBeGreaterThan(0);
    expect(first.practice?.questionIds.some((id) => first.check?.questionIds.includes(id))).toBe(false);
  });

  it("maps by words alone when no model answers", async () => {
    const profileId = newProfileId();
    const started = await startSession(profileId, readTyped(SHEET));
    const result = await confirmSession(profileId, started.id, started.items, PROFILE, { providers: [] });
    expect(result.ok && result.session.items.map((i) => [i.mapping?.subtopicId, i.mapping?.by])).toEqual([
      ["sec.mathematics.algebra.linear-equations", "match"],
      ["sec.mathematics.algebra.simultaneous-equations", "match"],
    ]);
  });

  it("gives a hint from the model, and keeps the private answer on the server", async () => {
    const calls: string[] = [];
    const provider = scripted(() => "What could you do to both sides so that only the term in $x$ is left on the left?", calls);
    const { profileId, session } = await confirmed(provider);
    const help = await requestHelp(profileId, session.id, "q1", "hint", undefined, PROFILE, { providers: [provider] });
    expect(help.ok).toBe(true);
    if (!help.ok) return;
    const turns = help.session.items[0]!.turns;
    expect(turns.map((t) => [t.role, t.source ?? null])).toEqual([["student", null], ["tutor", "ai"]]);
    expect(turns[1]!.text).toMatch(/both sides/);
    expect(help.session.items[0]!.solution?.values).toEqual([5]);
    expect(calls.filter((c) => c === "solve")).toHaveLength(1);
    // The page's view of it holds no trace of the answer.
    expect(JSON.stringify(buildSessionView(help.session, { mastery: {} }))).not.toMatch(/finalAnswer|"solution"/);
  });

  it("never shows a Guide me reply that gives the answer away: one rewrite, then the offline help", async () => {
    const calls: string[] = [];
    const provider = scripted(() => "Take 3 from both sides to get $2x = 10$, so $x = 5$.", calls);
    const { profileId, session } = await confirmed(provider);
    const help = await requestHelp(profileId, session.id, "q1", "guide", "How do I start?", PROFILE, { providers: [provider] });
    expect(help.ok && help.guarded).toBe(true);
    if (!help.ok) return;
    const reply = help.session.items[0]!.turns.at(-1)!;
    expect(reply.source).toBe("offline");
    expect(reply.text).not.toMatch(/x = 5|= ?5\b/);
    expect(calls.filter((c) => c === "help")).toHaveLength(2);
  });

  it("confirms an answer the student reached themselves", async () => {
    const provider = scripted(() => "Yes, $x = 5$ is right. Check it: $2(5) + 3 = 13$.");
    const { profileId, session } = await confirmed(provider);
    const help = await requestHelp(profileId, session.id, "q1", "guide", "I got x = 5", PROFILE, { providers: [provider] });
    expect(help.ok && help.session.items[0]!.turns.at(-1)!.source).toBe("ai");
  });

  it("teaches from a similar worked example, never the student's own question", async () => {
    const provider = scripted(() => "In the example, we undo the + 4 first, then divide. Use the same two moves on yours.");
    const { profileId, session } = await confirmed(provider);
    const help = await requestHelp(profileId, session.id, "q1", "teach", undefined, PROFILE, { providers: [provider] });
    if (!help.ok) throw new Error(help.message);
    const reply = help.session.items[0]!.turns.at(-1)!;
    expect(reply.example?.kind).toBe("worked");
    const card = buildSessionView(help.session, { mastery: {} }).items[0]!.examples[reply.example!.id];
    expect(card && card.kind === "worked" && card.problem).not.toContain("2x + 3 = 13");
  });

  it("falls back to the offline help with no model, saying so", async () => {
    const { profileId, session } = await confirmed(scripted(() => ""));
    const help = await requestHelp(profileId, session.id, "q2", "hint", undefined, PROFILE, { providers: [] });
    expect(help.ok && help.session.items[1]!.turns.at(-1)).toMatchObject({ source: "offline", text: expect.stringContaining("Simultaneous") });
  });

  it("reviews maths working line by line, finding the wrong line with no model", async () => {
    const { profileId, session } = await confirmed(scripted(() => ""));
    const review = await reviewAttempt(profileId, session.id, "q1", { lines: ["2x = 10", "x = 4"] }, PROFILE, { providers: [] });
    if (!review.ok) throw new Error(review.message);
    const attempt = review.session.items[0]!.attempt!;
    expect(attempt).toMatchObject({ kind: "maths", firstProblem: 1, solved: false });
    expect(attempt.checks?.[1]?.status).toBe("wrong");
  });

  it("sends other working to the tutor, and says plainly when no model can read it", async () => {
    const provider = scripted(() => "Adding the equations is right. Look again at what you did with the $-1$ in line 2.");
    const { profileId, session } = await confirmed(provider);
    const tutor = await reviewAttempt(profileId, session.id, "q2", { text: "3x = 6\nx = 2\ny = 7 - 2 = 4" }, PROFILE, { providers: [provider] });
    expect(tutor.ok && tutor.session.items[1]!.attempt).toMatchObject({ kind: "tutor", source: "ai" });
    const none = await reviewAttempt(profileId, session.id, "q2", { text: "3x = 6" }, PROFILE, { providers: [] });
    expect(none.ok && none.session.items[1]!.attempt?.kind).toBe("unavailable");
  });

  it("records bank answers once, lets the student skip the check or pick another subtopic, and deletes", async () => {
    const { profileId, session } = await confirmed(scripted(() => ""));
    const item = session.items[0]!;
    const q = item.check!.questionIds[0]!;
    await recordBankAnswer(profileId, session.id, "q1", q, true);
    await recordBankAnswer(profileId, session.id, "q1", q, false);
    await recordBankAnswer(profileId, session.id, "q1", "sec.mathematics.algebra.not-offered.q001", true);
    let stored = (await getHomework(profileId, session.id))!;
    expect(stored.items[0]!.check?.answered).toEqual({ [q]: true });

    await skipCheck(profileId, session.id, "q1");
    const other = item.mapping!.alternatives[0]!;
    await chooseSubtopic(profileId, session.id, "q1", other, PROFILE);
    await chooseSubtopic(profileId, session.id, "q1", "sec.mathematics.made.up", PROFILE);
    stored = (await getHomework(profileId, session.id))!;
    expect(stored.items[0]!.mapping).toMatchObject({ subtopicId: other, by: "student" });

    expect(await listHomework(profileId)).toHaveLength(1);
    expect(await deleteHomework(profileId, session.id)).toBe(true);
    expect(await deleteHomework(profileId, session.id)).toBe(false);
    expect(await listHomework(profileId)).toHaveLength(0);
  });

  it("keeps the 20 most recent sessions and clears with the profile", async () => {
    const profileId = newProfileId();
    for (let i = 0; i < 22; i++) await startSession(profileId, readTyped(`Solve $${i}x = 3$.`));
    const kept = await listHomework(profileId);
    expect(kept).toHaveLength(20);
    expect(kept[0]!.items[0]!.text).toContain("21x");
    await clearHomeworkFor(profileId);
    expect(await listHomework(profileId)).toHaveLength(0);
  });
});
