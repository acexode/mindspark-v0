import { describe, expect, it, vi } from "vitest";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { evidenceEventSchema } from "@/lib/domain/evidence/types";

vi.mock("server-only", () => ({}));
const { checkExamplePrediction, finishExampleWalk } = await import("./walk");
const { getWorkedExample, getMisconception } = await import("@/lib/content/loader");

const EX = "sec.mathematics.algebra.linear-equations.we01";
const NOW = new Date("2026-12-21T09:00:00.000Z");

function sink() {
  const events: EvidenceEvent[] = [];
  return { events, record: async (more: EvidenceEvent[]) => void events.push(...more) };
}

/** The predict step of the example, read from the content so the test follows the file. */
function predictStep() {
  const example = getWorkedExample(EX)!;
  const index = example.steps.findIndex((s) => s.predict);
  const predict = example.steps[index].predict!;
  const [wrong, misconceptionId] = Object.entries(predict.optionMisconceptions ?? {})[0];
  return { example, index, predict, wrong, misconceptionId };
}

describe("checkPredict on the server", () => {
  it("says right, reveals the step and records one predict event", async () => {
    const { example, index, predict } = predictStep();
    const { events, record } = sink();
    const result = await checkExamplePrediction({ exampleId: EX, step: index, optionId: predict.correctOptionId }, record, NOW);
    expect(result).toEqual({
      ok: true,
      outcome: { picked: predict.correctOptionId, correct: true, correctOptionId: predict.correctOptionId, math: example.steps[index].math, why: example.steps[index].why },
    });
    expect(events).toEqual([
      { k: "worked-example", at: NOW.toISOString(), sub: "sec.mathematics.algebra.linear-equations", ex: EX, act: "predict", step: index, ok: true, opt: predict.correctOptionId },
    ]);
    expect(evidenceEventSchema.safeParse(events[0]).success).toBe(true);
  });

  it("names the misconception behind a wrong pick kindly, in the catalogue's student wording", async () => {
    const { index, predict, wrong, misconceptionId } = predictStep();
    const { events, record } = sink();
    const result = await checkExamplePrediction({ exampleId: EX, step: index, optionId: wrong }, record, NOW);
    if (!result.ok) throw new Error(result.message);
    const misconception = getMisconception(misconceptionId)!;
    expect(result.outcome).toMatchObject({ correct: false, picked: wrong, correctOptionId: predict.correctOptionId });
    expect(result.outcome.misconception).toMatchObject({ id: misconceptionId, name: misconception.name, explanation: misconception.studentWording });
    // The lesson the student is already in is not offered back to them.
    for (const remedy of result.outcome.misconception!.remedies) expect(remedy.href.endsWith("/linear-equations")).toBe(false);
    expect(JSON.stringify(result)).not.toContain(misconception.description);
    expect(events[0]).toMatchObject({ ok: false, opt: wrong });
  });

  it("refuses unknown examples, non-predict steps and bad options without recording anything", async () => {
    const { index } = predictStep();
    const { events, record } = sink();
    expect(await checkExamplePrediction({ exampleId: `${EX}x`, step: index, optionId: "a" }, record)).toMatchObject({ ok: false });
    expect(await checkExamplePrediction({ exampleId: EX, step: 0, optionId: "a" }, record)).toMatchObject({ ok: false });
    expect(await checkExamplePrediction({ exampleId: EX, step: index, optionId: "z" }, record)).toEqual({ ok: false, message: "Pick one of the four options first." });
    expect(await checkExamplePrediction({ exampleId: EX, step: "2", optionId: "a" }, record)).toMatchObject({ ok: false });
    expect(await checkExamplePrediction({ exampleId: 42, step: index, optionId: "a" }, record)).toMatchObject({ ok: false });
    expect(events).toEqual([]);
  });
});

describe("finishing a walkthrough", () => {
  it("records the end and sends the closing check", async () => {
    const { events, record } = sink();
    expect(await finishExampleWalk(EX, record, NOW)).toEqual({ ok: true, check: getWorkedExample(EX)!.check });
    expect(events).toEqual([{ k: "worked-example", at: NOW.toISOString(), sub: "sec.mathematics.algebra.linear-equations", ex: EX, act: "end" }]);
  });

  it("records nothing for an example that does not exist", async () => {
    const { events, record } = sink();
    expect(await finishExampleWalk("sec.mathematics.algebra.linear-equations.we99", record)).toMatchObject({ ok: false });
    expect(events).toEqual([]);
  });
});
