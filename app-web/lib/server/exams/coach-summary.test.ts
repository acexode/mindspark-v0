import { MockLanguageModelV1 } from "ai/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SummaryFacts } from "@/lib/domain/exam-analytics/summary";
import type { TutorProvider } from "@/lib/server/ai/providers";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/profile/tutor-key-store", () => ({ getTutorKey: async () => null }));
const { writeCoachSummary } = await import("./coach-summary");

const facts: SummaryFacts = {
  paper: "UTME full mock",
  headline: "Your quickest win is moving on from questions that hold you up: about 9.5 marks on this paper.",
  score: "Score: 212 of 400. Aim: Target 230.",
  time: "Time: 118 of 120 minutes used.",
  findings: [{ kind: "sinks", title: "9 questions held you up", body: "Between them they took 14 minutes more than your usual pace.", action: "Flag it and move on.", keep: false }],
  trend: [],
};
const tail = " Next time, when a question has taken twice your usual time, choose your best guess, flag it and come back at the end if time allows.";

function fake(replies: string[]) {
  const prompts: string[] = [];
  let call = 0;
  const model = new MockLanguageModelV1({
    doGenerate: async ({ prompt }) => {
      prompts.push(JSON.stringify(prompt));
      return { text: replies[Math.min(call++, replies.length - 1)], finishReason: "stop", usage: { promptTokens: 1, completionTokens: 1 }, rawCall: { rawPrompt: null, rawSettings: {} } };
    },
  });
  const provider: TutorProvider = { name: "ai", modelId: "fake", model, timeoutMs: 1000 };
  return { provider, prompts, calls: () => call };
}

beforeEach(() => vi.spyOn(console, "warn").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe("writeCoachSummary", () => {
  it("stores a clean paragraph with the prompt version", async () => {
    const f = fake([JSON.stringify({ summary: `Nine questions held you up on this paper, 14 minutes more than your usual pace.${tail}` })]);
    const s = await writeCoachSummary(facts, [f.provider]);
    expect(s?.version).toBe("coach-summary-v2");
    expect(s?.source).toBe("ai");
    expect(s?.text).toMatch(/^Nine questions/);
  });

  it("sends an invented number back once, then gives up rather than show it", async () => {
    const f = fake([JSON.stringify({ summary: `You lost about 20 minutes on hard questions.${tail}` })]);
    expect(await writeCoachSummary(facts, [f.provider])).toBeNull();
    expect(f.calls()).toBe(2);
    expect(f.prompts[1]).toMatch(/20, which is not in the findings/);
  });

  it("never sends the paper's questions or answer key", async () => {
    const f = fake([JSON.stringify({ summary: `Nine questions held you up on this paper, 14 minutes more than your usual pace.${tail}` })]);
    await writeCoachSummary(facts, [f.provider]);
    expect(f.prompts[0]).not.toMatch(/correctOptionId|markingGuide|"stem"/);
  });
});
