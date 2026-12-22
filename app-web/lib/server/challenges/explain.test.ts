import path from "node:path";
import { MockLanguageModelV1 } from "ai/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadChallenges } from "@/lib/content/challenges-load";
import type { Challenge } from "@/lib/content/challenge-schema";
import type { TutorProvider } from "@/lib/server/ai/providers";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/profile/tutor-key-store", () => ({ getTutorKey: async () => null }));
const { challengeText, markChallengeExplanation } = await import("./explain");

const tiling = loadChallenges(path.join(process.cwd(), "content")).challenges.find((c) => c.id === "sec.challenge.tiling-a-room") as Challenge;

function provider(reply: string | Error): TutorProvider {
  const model = new MockLanguageModelV1({
    doGenerate: async () => {
      if (reply instanceof Error) throw reply;
      return { text: reply, finishReason: "stop", usage: { promptTokens: 1, completionTokens: 1 }, rawCall: { rawPrompt: null, rawSettings: {} } };
    },
  });
  return { name: "ollama", modelId: "test", model, timeoutMs: 1_000 };
}

const answer =
  "I found the floor area as length times the width, 22.68 square metres. Then I divided by the area of one tile to get 63 tiles, added 10% extra for breakage and rounded up to 18 cartons, because shops sell whole cartons.";

beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe("markChallengeExplanation", () => {
  it("marks with the quick check when no model answers, coverage worked out by code", async () => {
    const out = await markChallengeExplanation(tiling, answer, "a friend", [provider(new Error("connect ECONNREFUSED"))]);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.record.mode).toBe("quick");
    expect(out.record.points.filter((p) => p.status === "covered").map((p) => p.id)).toEqual(["kp1", "kp2", "kp3", "kp4"]);
    expect(out.record.points.find((p) => p.id === "kp5")?.status).toBe("missing");
    expect(out.record.coverage).toBe(80);
  });

  it("takes the model's marking, but a covered point without a quote from the answer drops to partly", async () => {
    const reply = JSON.stringify({
      points: [
        { id: "kp1", status: "covered", quote: "length times the width" },
        { id: "kp2", status: "covered", quote: "divided by the area of one tile" },
        { id: "kp3", status: "covered", quote: "added 10% extra for breakage" },
        { id: "kp4", status: "covered", quote: "rounded up to 18 cartons" },
        { id: "kp5", status: "covered", quote: "the tiler's labour and the cement" },
      ],
      incorrect: [],
      followUp: "What else goes into the cost of the job?",
    });
    const out = await markChallengeExplanation(tiling, answer, "a friend", [provider(reply)]);
    expect(out.ok && out.record.mode).toBe("ai");
    expect(out.ok && out.record.points.map((p) => p.status)).toEqual(["covered", "covered", "covered", "covered", "partly"]);
  });

  it("flags a common error the challenge names", async () => {
    const out = await markChallengeExplanation(tiling, "I worked out the area and the tiles, then I rounded down to 17 cartons to save money for her.", "a friend", [provider(new Error("down"))]);
    expect(out.ok && out.record.incorrect.length).toBe(1);
  });

  it("gives the model the scenario and every worked solution, within a bound", () => {
    const text = challengeText(tiling);
    expect(text).toContain(tiling.scenario.setting.slice(0, 40));
    for (const stage of tiling.stages) expect(text).toContain(stage.title);
    expect(text.length).toBeLessThanOrEqual(5000);
  });
});
