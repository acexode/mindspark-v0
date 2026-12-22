import { describe, expect, it } from "vitest";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { pickExample, walkedLabel, walkedThrough } from "./walked";

const S = "sec.mathematics.algebra.linear-equations";
const at = "2026-12-20T10:00:00.000Z";

describe("walkedThrough", () => {
  it("counts only walkthroughs that reached the end", () => {
    const events: EvidenceEvent[] = [
      { k: "worked-example", at, sub: S, ex: `${S}.we01`, act: "predict", step: 1, ok: false, opt: "b" },
      { k: "worked-example", at, sub: S, ex: `${S}.we02`, act: "end" },
      { k: "lesson", at, sub: S },
    ];
    expect([...walkedThrough(events)]).toEqual([`${S}.we02`]);
  });
});

describe("walkedLabel", () => {
  const ids = [`${S}.we01`, `${S}.we02`, `${S}.we03`];
  it("says how many of a subtopic's examples are done", () => {
    expect(walkedLabel(ids, new Set())).toBeNull();
    expect(walkedLabel(ids, new Set([`${S}.we02`]))).toBe("1 of 3 walked through");
    expect(walkedLabel(ids, new Set(ids))).toBe("All 3 walked through");
    expect(walkedLabel([`${S}.we01`], new Set([`${S}.we01`]))).toBe("Walked through");
  });
});

describe("pickExample", () => {
  const a = { id: `${S}.we01`, misconceptionIds: [] };
  const b = { id: `${S}.we02`, misconceptionIds: ["sec.mathematics.mc.sign-not-changed-when-moving-terms"] };
  const c = { id: `${S}.we03` };
  it("prefers one tagged with the mistake, then one not yet walked through", () => {
    expect(pickExample([a, b, c], new Set(), "sec.mathematics.mc.sign-not-changed-when-moving-terms")).toBe(b);
    expect(pickExample([a, b, c], new Set([a.id]))).toBe(b);
    expect(pickExample([a, b, c], new Set([a.id, b.id, c.id]))).toBe(a);
    expect(pickExample([], new Set())).toBeNull();
  });
});
