import { describe, expect, it } from "vitest";
import { compactEvents, compactionCutoff, countsBySubtopic } from "./compaction";
import type { AnswerSource, EvidenceEvent } from "./types";

const A = "sec.mathematics.algebra.linear-equations";
const B = "sec.physics.motion.speed";
const CUTOFF = "2025-06-01T00:00:00.000Z";
const OLD = "2024-01-01T00:00:00.000Z";
const NEW = "2026-01-01T00:00:00.000Z";

const ans = (at: string, sub: string, ok: boolean, src: AnswerSource = "practice"): EvidenceEvent => ({ k: "answer", at, q: `${sub}.q001`, sub, ok, src });

/** A deterministic mix of every kind, on both sides of the cut-off. */
function mixed(n: number): EvidenceEvent[] {
  const out: EvidenceEvent[] = [];
  for (let i = 0; i < n; i++) {
    const at = i % 3 === 0 ? NEW : OLD;
    const sub = i % 2 === 0 ? A : B;
    out.push(ans(at, sub, i % 4 !== 0));
    if (i % 5 === 0) out.push({ k: "lesson", at, sub });
    if (i % 7 === 0) out.push({ k: "tutor", at, mode: "explain" });
    if (i % 7 === 1) out.push({ k: "tutor", at, sub, mode: "hint" });
    if (i % 11 === 0) out.push({ k: "exam", at, session: `s${i}`, kind: "utme-full" });
    if (i % 13 === 0) out.push({ k: "teachback", at, sub, score: 0.5, missing: [] });
    if (i % 17 === 0) out.push({ k: "misconception", at, id: "sec.mathematics.mc.sign-flip", status: "suspected" });
  }
  return out;
}

describe("compactionCutoff", () => {
  it("is eighteen months back by default", () => {
    expect(compactionCutoff(new Date("2026-12-01T00:00:00.000Z"))).toBe(CUTOFF);
  });
});

describe("compactEvents", () => {
  it.each([1, 10, 97, 500])("keeps every per-subtopic count exact (%i answers)", (n) => {
    const events = mixed(n);
    const { events: compacted } = compactEvents(events, CUTOFF);
    expect(countsBySubtopic(compacted)).toEqual(countsBySubtopic(events));
  });

  it("stays exact when compacted again with a later cut-off, merging the earlier summaries", () => {
    const events = mixed(200);
    const once = compactEvents(events, CUTOFF).events;
    const twice = compactEvents([...once, ans("2026-06-01T00:00:00.000Z", A, true)], "2027-01-01T00:00:00.000Z").events;
    expect(countsBySubtopic(twice)).toEqual(countsBySubtopic([...events, ans("2026-06-01T00:00:00.000Z", A, true)]));
    expect(twice.filter((e) => e.k === "summary" && e.sub === A)).toHaveLength(1);
  });

  it("folds old events into one summary per subtopic and keeps new ones in order", () => {
    const events = [ans(OLD, A, true), ans(OLD, A, false), ans(OLD, B, true), { k: "exam", at: OLD, session: "s", kind: "ssce-objective" } as EvidenceEvent, ans(NEW, A, false)];
    const { events: out, folded } = compactEvents(events, CUTOFF);
    expect(folded).toBe(4);
    expect(out).toEqual([
      { k: "summary", at: CUTOFF, from: OLD, exams: 1, answers: 0, correct: 0, lessons: 0, tutor: 0, teachback: 0 },
      { k: "summary", at: CUTOFF, from: OLD, sub: A, answers: 2, correct: 1, lessons: 0, tutor: 0, teachback: 0, exams: 0 },
      { k: "summary", at: CUTOFF, from: OLD, sub: B, answers: 1, correct: 1, lessons: 0, tutor: 0, teachback: 0, exams: 0 },
      ans(NEW, A, false),
    ]);
  });

  it("never folds a misconception's status history", () => {
    const mc: EvidenceEvent = { k: "misconception", at: OLD, id: "sec.mathematics.mc.sign-flip", status: "confirmed" };
    const { events: out } = compactEvents([mc, ans(OLD, A, true)], CUTOFF);
    expect(out).toContainEqual(mc);
  });

  it("returns the log unchanged when nothing is old enough", () => {
    const events = [ans(NEW, A, true), { k: "lesson", at: NEW, sub: B } as EvidenceEvent];
    expect(compactEvents(events, CUTOFF)).toEqual({ events, folded: 0 });
  });
});
