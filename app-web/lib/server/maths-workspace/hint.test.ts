import { MockLanguageModelV1 } from "ai/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkWork } from "@/lib/domain/maths-workspace/check";
import { problemFromStatement } from "@/lib/domain/maths-workspace/problems";
import type { TutorProvider } from "@/lib/server/ai/providers";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/profile/tutor-key-store", () => ({ getTutorKey: async () => null }));
vi.mock("@/lib/server/profile/store", () => ({ readProfileOrDefault: async () => ({ ageBand: "15-17", educationLevel: "secondary" }) }));
vi.mock("@/lib/content/loader", () => ({
  getSubtopic: () => null,
  getMisconception: (id: string) => ({ id, name: "Not changing the sign", studentWording: "You moved a term without changing its sign." }),
}));
const limited = vi.hoisted(() => ({ kind: null as string | null }));
vi.mock("@/lib/server/ai/usage/meter", () => ({ meter: async () => ({ providers: [], limited: limited.kind }) }));
const { workspaceHint } = await import("./hint");

function fake(reply: string | Error): TutorProvider {
  const model = new MockLanguageModelV1({
    doGenerate: async () => {
      if (reply instanceof Error) throw reply;
      return { text: reply, finishReason: "stop", usage: { promptTokens: 1, completionTokens: 1 }, rawCall: { rawPrompt: null, rawSettings: {} } };
    },
  });
  return { name: "cloud", modelId: "fake", model, timeoutMs: 1000 };
}

const problem = problemFromStatement({ id: "sec.mathematics.algebra.linear-equations.ex1", statement: "Solve $7x + 1 = 3x + 13$.", finalAnswer: "x = 3" })!;
const lines = ["7x-3x=13+1"];
const check = checkWork(problem, lines);

beforeEach(() => {
  limited.kind = null;
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("workspace hints", () => {
  it("uses the tutor's nudge when a model answers, and names the slip", async () => {
    const hint = await workspaceHint(problem, lines, check, { providers: [fake("What happens to the sign of 1 when it crosses the equals sign?")] });
    expect(hint).toMatchObject({ source: "tutor", text: expect.stringContaining("sign of 1") });
    expect(hint.misconception?.name).toBe("Not changing the sign");
  });

  it("falls back to the quick hint with no model, saying nothing about allowances", async () => {
    const hint = await workspaceHint(problem, lines, check);
    expect(hint.source).toBe("quick");
    expect(hint.text.length).toBeGreaterThan(20);
    expect(hint.notice).toBeUndefined();
  });

  it("says why when the allowance is used up", async () => {
    limited.kind = "student";
    const hint = await workspaceHint(problem, lines, check);
    expect(hint.source).toBe("quick");
    expect(hint.notice).toMatch(/quick hints still work/);
  });

  it("never shows a reply that gives the answer away", async () => {
    const hint = await workspaceHint(problem, lines, check, { providers: [fake("Move the 1 across to get 4x = 12, so x = 3.")] });
    expect(hint.source).toBe("quick");
    expect(hint.text).not.toMatch(/x\s*=\s*3/);
  });

  it("falls back when the model fails", async () => {
    const hint = await workspaceHint(problem, lines, check, { providers: [fake(new Error("timeout"))] });
    expect(hint.source).toBe("quick");
  });
});
