import { describe, expect, it } from "vitest";
import { documentChecks } from "./document-checks";
import { advance, currentTurn, endEarly, progressOf, recordAnswer, startSession, withinTime } from "./flow";
import { vivaKind } from "./kinds";
import { buildReport, reportReplySchema, strongestAndWeakest } from "./report";
import type { PlannedQuestion, VivaSection, VivaSession } from "./types";
import { toSessionView } from "./view";

const SECTIONS: VivaSection[] = [
  { id: "s1", title: "Abstract", text: "This project designs a solar powered water pump for small farms in Kano State.", askable: true },
  { id: "s2", title: "Methodology", text: "Twenty farms were chosen at random from the cooperative list.", askable: true },
];
const defence = vivaKind("project-defence")!;
const q = (question: string, sectionId = "s1"): PlannedQuestion => ({ personaId: "external", question, cite: { from: "heading", sectionId }, by: "notes" });
const at = (minute: number) => new Date(Date.UTC(2026, 11, 22, 9, minute));

function session(): VivaSession {
  return {
    id: "v-test",
    kind: "project-defence",
    title: "Solar pump",
    createdAt: at(0).toISOString(),
    updatedAt: at(0).toISOString(),
    source: { kind: "document", totalChars: 200, truncated: false },
    sections: SECTIONS,
    settings: { length: "short", timerSeconds: 120 },
    status: "ready",
    plan: [],
    turns: [],
    dropped: 0,
  };
}

describe("session flow", () => {
  it("asks one question at a time, follows up, then moves on and finishes", () => {
    let s = startSession(session(), q("Summarise your project."), [q("Why twenty farms?", "s2")], "online", 2, at(1));
    expect(s.status).toBe("live");
    expect(s.dropped).toBe(2);
    expect(currentTurn(s)?.question).toBe("Summarise your project.");

    expect(recordAnswer(s, "t9", { kind: "answer", text: "x" }, at(2))).toBeNull();
    s = recordAnswer(s, "t1", { kind: "answer", text: "  A solar pump for farms.  " }, at(2))!;
    expect(s.turns[0]).toMatchObject({ answer: "A solar pump for farms.", answeredAt: at(2).toISOString() });
    expect(currentTurn(s)).toBeNull();
    expect(recordAnswer(s, "t1", { kind: "answer", text: "again" }, at(2))).toBeNull();

    s = advance(s, { ...q("How much would it cost?"), by: "model" }, at(3));
    expect(s.turns[1]).toMatchObject({ id: "t2", kind: "follow-up", askedAt: at(3).toISOString() });
    s = advance(recordAnswer(s, "t2", { kind: "pass" }, at(4))!, null, at(4));
    expect(s.turns[2]).toMatchObject({ id: "t3", kind: "main", question: "Why twenty farms?" });
    expect(progressOf(s)).toEqual({ mainAsked: 2, mainTotal: 2, followUps: 1 });
    s = advance(recordAnswer(s, "t3", { kind: "answer", text: "Budget." }, at(5))!, null, at(5));
    expect(s.status).toBe("finished");
    expect(currentTurn(s)).toBeNull();
  });

  it("ends early, keeping only what was answered", () => {
    const s = endEarly(startSession(session(), q("Summarise."), [q("Next?")], "local", 0, at(1)), at(2));
    expect(s).toMatchObject({ status: "finished", plan: [], turns: [] });
  });

  it("judges time on the server's clock, with a little grace", () => {
    expect(withinTime({ askedAt: at(0).toISOString(), answeredAt: new Date(at(2).getTime() + 10_000).toISOString() }, 120)).toBe(true);
    expect(withinTime({ askedAt: at(0).toISOString(), answeredAt: at(3).toISOString() }, 120)).toBe(false);
    expect(withinTime({ askedAt: at(0).toISOString(), answeredAt: at(30).toISOString() }, null)).toBe(true);
  });

  it("never sends the questions still to come to the browser", () => {
    const s = startSession(session(), q("Summarise."), [q("A secret question about method?")], "online", 0, at(1));
    const view = toSessionView(s);
    expect(JSON.stringify(view)).not.toContain("secret question");
    expect(view.progress.mainTotal).toBe(2);
    expect(view.current?.cite.label).toBe("Abstract");
  });
});

describe("the report", () => {
  function finished(): VivaSession {
    let s = startSession(session(), q("Summarise."), [q("Why?", "s2"), q("Cost?")], "online", 0, at(1));
    s = advance(recordAnswer(s, "t1", { kind: "answer", text: "A pump." }, at(2))!, null, at(2));
    s = advance(recordAnswer(s, "t2", { kind: "pass" }, at(3))!, null, at(3));
    s = advance(recordAnswer(s, "t3", { kind: "answer", text: "About ₦400,000." }, at(4))!, null, at(4));
    return s;
  }

  const reply = reportReplySchema.parse({
    overall: "A clear start.",
    answers: [
      { q: 1, clarity: 4, accuracy: 3, depth: 2, challenge: 3, comment: "Clear.", better: "Add a number." },
      { q: 2, clarity: 4, accuracy: 4, depth: 4, challenge: 4, comment: "Passed, should be ignored.", better: "-" },
      { q: 3, clarity: "2", accuracy: 1.6, depth: 9, challenge: 2, comment: "Thin.", better: "Show the costing." },
    ].map((a) => ({ ...a, depth: Math.min(4, Number(a.depth)) })),
    prepare: [{ question: "How did you size the panel?", sectionId: "s2", why: "Your method is brief." }, { question: "What next?", sectionId: "s99", why: "-" }],
    fixes: [
      { sectionId: "s2", quote: "chosen at random from the cooperative list", fix: "Say how the random choice was made." },
      { sectionId: "s1", quote: "a wind turbine for the whole country", fix: "This quote is invented and must be dropped." },
    ],
  });

  it("keeps scores only for answered questions, rounded into 1 to 4", () => {
    const report = buildReport(reply, finished(), defence, { source: "online", promptVersion: "viva-1", createdAt: at(5).toISOString() });
    expect(report.answers.map((a) => a.turnId)).toEqual(["t1", "t3"]);
    expect(report.answers[1].scores).toEqual({ clarity: 2, accuracy: 2, depth: 4, challenge: 2 });
    expect(report.prepare[1].sectionId).toBeUndefined();
  });

  it("drops a document fix whose quote is not in the document, and fills to three from the heading check", () => {
    const report = buildReport(reply, finished(), defence, { source: "online", promptVersion: "viva-1", createdAt: at(5).toISOString() });
    expect(report.fixes).toHaveLength(3);
    expect(report.fixes[0]).toMatchObject({ by: "model", sectionId: "s2" });
    expect(report.fixes.slice(1).every((f) => f.by === "check")).toBe(true);
    expect(report.fixesAbout).toBe("document");
  });

  it("names the strongest and weakest answers by total score", () => {
    const scores = (n: 1 | 2 | 3 | 4) => ({ clarity: n, accuracy: n, depth: n, challenge: n });
    expect(strongestAndWeakest([{ turnId: "t1", scores: scores(2), comment: "", better: "" }, { turnId: "t3", scores: scores(4), comment: "", better: "" }])).toEqual({ strongest: "t3", weakest: "t1" });
    expect(strongestAndWeakest([{ turnId: "t1", scores: scores(2), comment: "", better: "" }])).toEqual({ strongest: "t1", weakest: null });
  });
});

describe("Mindspark's check of the document's headings", () => {
  it("asks for the sections a defence panel expects", () => {
    const fixes = documentChecks(defence, SECTIONS).map((f) => f.text);
    expect(fixes.some((f) => /results section/.test(f))).toBe(true);
    expect(fixes.some((f) => /abstract/.test(f))).toBe(false);
    expect(fixes.some((f) => /“Methodology” is short/.test(f))).toBe(true);
  });

  it("asks for headings first when the document had none", () => {
    const parts = [{ id: "s1", title: "Part 1: “Water is…”", text: "x", askable: true }];
    expect(documentChecks(defence, parts)[0].text).toMatch(/Add clear headings/);
  });
});

describe("criteria averages", () => {
  it("averages each criterion to one decimal place, and is empty with no scored answers", async () => {
    const { criteriaAverages } = await import("./report");
    const f = (clarity: 1 | 2 | 3 | 4, depth: 1 | 2 | 3 | 4) => ({ turnId: "t", scores: { clarity, accuracy: 3 as const, depth, challenge: 2 as const }, comment: "", better: "" });
    expect(criteriaAverages([f(4, 1), f(3, 2), f(3, 2)])).toEqual({ clarity: 3.3, accuracy: 3, depth: 1.7, challenge: 2 });
    expect(criteriaAverages([])).toBeNull();
  });
});

describe("question numbers", () => {
  it("count main questions only, and a follow-up shares the number of the question it follows", async () => {
    const { mainNumberAt } = await import("./view");
    const turns = [{ kind: "main" as const }, { kind: "follow-up" as const }, { kind: "main" as const }, { kind: "main" as const }, { kind: "follow-up" as const }];
    expect(turns.map((_, i) => mainNumberAt(turns, i))).toEqual([1, 1, 2, 3, 3]);
  });
});
