// @vitest-environment node
import { generateText, streamText } from "ai";
import { MockLanguageModelV1, simulateReadableStream } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { lagosDay } from "@/lib/domain/ai-usage/day";
import { newProfileId, STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";
import type { TutorProvider } from "../providers";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/auth", () => ({ currentProfileId: async () => null }));
vi.mock("@/lib/server/profile/store", () => ({ readProfile: async () => null }));
const { usageRepo, replyCacheRepo } = await import("./store");
const { meter, resetMeterForTests } = await import("./meter");

const usage = { promptTokens: 3000, completionTokens: 300 };

function operatorModel(text = "An answer.") {
  return new MockLanguageModelV1({
    doGenerate: async () => ({ text, finishReason: "stop", usage, rawCall: { rawPrompt: null, rawSettings: {} } }),
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "text-delta" as const, textDelta: text },
          { type: "finish" as const, finishReason: "stop" as const, usage },
        ],
      }),
      rawCall: { rawPrompt: null, rawSettings: {} },
    }),
  });
}

const provider = (billing: TutorProvider["billing"], name: TutorProvider["name"] = "ai"): TutorProvider => ({
  name,
  modelId: "gpt-4o-mini",
  model: operatorModel(),
  timeoutMs: 1000,
  billing,
});

/** Lets the fire-and-forget usage write land. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

describe.each(STORE_MODES)("AI usage (%s store)", (mode) => {
  useStoreMode(mode);
  beforeEach(() => resetMeterForTests());

  it("adds calls to one row per day, profile and feature, and totals them", async () => {
    const a = newProfileId();
    const b = newProfileId();
    const day = "2026-12-20";
    await usageRepo().add({ day, profileId: a, feature: "tutor", calls: 1, inputTokens: 100, outputTokens: 10, costMicros: 21 });
    await usageRepo().add({ day, profileId: a, feature: "tutor", calls: 1, inputTokens: 200, outputTokens: 20, costMicros: 42 });
    await usageRepo().add({ day, profileId: b, feature: "topic-guide", calls: 2, inputTokens: 5000, outputTokens: 4000, costMicros: 3150 });
    await usageRepo().add({ day: "2026-12-19", profileId: b, feature: "tutor", calls: 1, inputTokens: 1, outputTokens: 1, costMicros: 1 });

    expect(await usageRepo().forProfileDay(a, day)).toEqual([{ day, profileId: a, feature: "tutor", calls: 2, inputTokens: 300, outputTokens: 30, costMicros: 63 }]);
    expect(await usageRepo().dayCost(day)).toBe(63 + 3150);
    const totals = await usageRepo().dayTotals(["2026-12-18", "2026-12-19", day]);
    expect(totals.map((t) => [t.day, t.calls, t.costMicros, t.profiles])).toEqual([
      ["2026-12-19", 1, 1, 1],
      [day, 4, 3213, 2],
    ]);
    const top = await usageRepo().topProfiles("2026-12-19", day, 10);
    expect(top.map((t) => [t.profileId, t.costMicros])).toEqual([
      [b, 3151],
      [a, 63],
    ]);
  });

  it("keeps shared replies by key until they are older than asked, and counts hits", async () => {
    await replyCacheRepo().put({ key: `k-${mode}`, feature: "tutor", promptVersion: "tutor-v3.1.0", source: "ai", reply: "Shared explanation." });
    expect(await replyCacheRepo().get(`k-${mode}`, 60_000)).toMatchObject({ reply: "Shared explanation.", source: "ai" });
    expect(await replyCacheRepo().get("missing", 60_000)).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(await replyCacheRepo().get(`k-${mode}`, 1)).toBeNull();
    expect(await replyCacheRepo().prune(1)).toBeGreaterThanOrEqual(1);
  });

  it("records an operator call with its tokens and cost, and never a student's own key or the local model", async () => {
    const profileId = newProfileId();
    const metered = await meter("tutor", [provider("student", "cloud"), provider("local", "ollama"), provider("operator")], { profileId, level: "secondary" });
    expect(metered.limited).toBeNull();
    for (const p of metered.providers) await generateText({ model: p.model, prompt: "Hello" });
    await settle();
    expect(await usageRepo().forProfileDay(profileId, lagosDay())).toEqual([
      { day: lagosDay(), profileId, feature: "tutor", calls: 1, inputTokens: 3000, outputTokens: 300, costMicros: 630 },
    ]);
  });

  it("records streamed calls too", async () => {
    const profileId = newProfileId();
    const [p] = (await meter("material-chat", [provider("operator")], { profileId, level: "undergraduate" })).providers;
    const result = streamText({ model: p.model, prompt: "Hello" });
    for await (const _ of result.textStream) void _;
    await settle();
    expect(await usageRepo().forProfileDay(profileId, lagosDay())).toMatchObject([{ feature: "material-chat", calls: 1, inputTokens: 3000, outputTokens: 300 }]);
  });

  it("leaves the operator's model out once the student's allowance is used, keeping their own key unlimited", async () => {
    const profileId = newProfileId();
    await usageRepo().add({ day: lagosDay(), profileId, feature: "tutor", calls: 20, inputTokens: 1, outputTokens: 1, costMicros: 120_000 });

    const limited = await meter("tutor-scope", [provider("local", "ollama"), provider("operator")], { profileId, level: "secondary" });
    expect(limited.limited).toBe("student");
    expect(limited.providers.map((p) => p.name)).toEqual(["ollama"]);

    const ownKey = await meter("tutor", [provider("student", "cloud"), provider("operator")], { profileId, level: "secondary" });
    expect(ownKey).toMatchObject({ limited: null });
    expect(ownKey.providers.map((p) => p.name)).toEqual(["cloud"]);

    // Theory marking is a separate allowance, so it still works.
    expect((await meter("theory-marking", [provider("operator")], { profileId, level: "secondary" })).limited).toBeNull();
  });

  it("stops everyone at the daily ceiling and warns the operator once", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    // Earlier tests in this file spent a little today: the ceiling is set $0.001 above that.
    const already = await usageRepo().dayCost(lagosDay());
    const env = { AI_GLOBAL_DAILY_USD: String((already + 1000) / 1_000_000) };
    await usageRepo().add({ day: lagosDay(), profileId: newProfileId(), feature: "tutor", calls: 1, inputTokens: 1, outputTokens: 1, costMicros: 900 });
    const before = await meter("tutor", [provider("operator")], { profileId: newProfileId(), level: "secondary", env });
    expect(before.limited).toBeNull();
    expect(warn.mock.calls.filter(([line]) => String(line).includes("WARNING"))).toHaveLength(1);

    resetMeterForTests();
    await usageRepo().add({ day: lagosDay(), profileId: newProfileId(), feature: "tutor", calls: 1, inputTokens: 1, outputTokens: 1, costMicros: 200 });
    const after = await meter("tutor", [provider("operator")], { profileId: newProfileId(), level: "secondary", env });
    expect(after).toMatchObject({ limited: "global", providers: [] });
    expect(warn.mock.calls.some(([line]) => String(line).includes("CEILING REACHED"))).toBe(true);
    warn.mockRestore();
  });
});
