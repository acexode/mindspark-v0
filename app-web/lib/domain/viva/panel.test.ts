import { describe, expect, it } from "vitest";
import { acceptFollowUp, mayFollowUp } from "./follow-up";
import { checkCitation, isQuoted } from "./grounding";
import { vivaKind, VIVA_KINDS } from "./kinds";
import { likelyQuestions, openingQuestion } from "./panel-notes";
import { buildPlan, interleave } from "./plan";
import { persona } from "./personas";
import { digest, followUpSystem, planSystem, reportSystem } from "./prompts";
import type { VivaSection, VivaTurn } from "./types";

const SECTIONS: VivaSection[] = [
  { id: "s1", title: "Abstract", text: "This project designs a solar powered water pump for small farms in Kano State.", askable: true },
  {
    id: "s2",
    title: "Chapter Three: Methodology",
    text: "Twenty farms were chosen at random from the cooperative list. The pump was sized from the daily water demand of one hectare of tomatoes.",
    askable: true,
  },
  { id: "s3", title: "References", text: "Adamu, S. (2019). Solar irrigation in Northern Nigeria.", askable: false },
];
const defence = vivaKind("project-defence")!;

describe("grounding", () => {
  it("accepts a quote copied from the section, whatever the case and punctuation", () => {
    expect(isQuoted("twenty farms were chosen at random", SECTIONS[1].text)).toBe(true);
    expect(isQuoted("“Twenty farms were chosen, at random”", SECTIONS[1].text)).toBe(true);
  });

  it("refuses a quote the document never says, or one too short to check", () => {
    expect(isQuoted("we interviewed fifty government officials", SECTIONS[1].text)).toBe(false);
    expect(isQuoted("pump", SECTIONS[1].text)).toBe(false);
  });

  it("checks a citation against the right section, and never a section the panel does not question", () => {
    expect(checkCitation({ from: "section", sectionId: "s2", quote: "daily water demand of one hectare" }, SECTIONS)).not.toBeNull();
    expect(checkCitation({ from: "section", sectionId: "s1", quote: "daily water demand of one hectare" }, SECTIONS)).toBeNull();
    expect(checkCitation({ from: "section", sectionId: "s3", quote: "Solar irrigation in Northern Nigeria" }, SECTIONS)).toBeNull();
    expect(checkCitation({ from: "section", sectionId: "s9", quote: "anything at all here" }, SECTIONS)).toBeNull();
  });
});

describe("the panel's plan", () => {
  const reply = {
    questions: [
      { examiner: "supervisor", sectionId: "s2", quote: "Twenty farms were chosen at random", question: "Why twenty farms, and how random was the choice really?" },
      { examiner: "external", sectionId: "s2", quote: "we surveyed every farm in Nigeria", question: "How did you survey every farm?" },
      { examiner: "industry", sectionId: "s1", quote: "solar powered water pump for small farms", question: "What would one of these pumps cost a farmer?" },
      { examiner: "registrar", sectionId: "s1", quote: "solar powered water pump for small farms", question: "Who paid your fees?" },
      { examiner: "supervisor", sectionId: "s2", quote: "Twenty farms were chosen at random", question: "Why twenty farms, and how random was the choice really?" },
    ],
  };

  it("drops questions whose quote is not in the source, examiners not on the panel and repeats", () => {
    const plan = buildPlan(reply, defence, SECTIONS, 3);
    expect(plan.dropped).toBe(3);
    expect(plan.questions).toHaveLength(2);
    expect(plan.questions.every((q) => q.by === "model")).toBe(true);
  });

  it("tops up from Mindspark's own notes when too few survive, pointing at real headings", () => {
    const plan = buildPlan({ questions: [] }, defence, SECTIONS, 5);
    expect(plan.questions).toHaveLength(4);
    expect(plan.questions.every((q) => q.by === "notes" && q.cite.from === "heading")).toBe(true);
    expect(plan.questions.some((q) => /method/i.test(q.question))).toBe(true);
  });

  it("works with no model reply at all", () => {
    expect(buildPlan(null, defence, SECTIONS, 4).questions).toHaveLength(3);
  });

  it("shares the questions round the panel, the chair's colleagues first", () => {
    const q = (personaId: "supervisor" | "external" | "industry", n: number) => ({ personaId, question: `${personaId} ${n}`, cite: { from: "heading" as const, sectionId: "s1" }, by: "notes" as const });
    const order = interleave([q("supervisor", 1), q("supervisor", 2), q("external", 1), q("industry", 1)], defence.panel).map((x) => x.question);
    expect(order).toEqual(["external 1", "industry 1", "supervisor 1", "supervisor 2"]);
  });
});

describe("Mindspark's own notes", () => {
  it("opens every kind with its chair, pointing at a section", () => {
    for (const kind of VIVA_KINDS) {
      const opening = openingQuestion(kind, SECTIONS, "The importance of reading");
      expect(opening.personaId).toBe(kind.panel[0]);
      expect(opening.question.length).toBeGreaterThan(20);
      expect(opening.cite.from).toBe("heading");
    }
  });

  it("asks about the methodology and leaves the references alone", () => {
    const notes = likelyQuestions(defence, SECTIONS);
    expect(notes.some((n) => n.cite.from === "heading" && n.cite.sectionId === "s2")).toBe(true);
    expect(notes.some((n) => n.cite.from === "heading" && n.cite.sectionId === "s3")).toBe(false);
    expect(notes.every((n) => defence.panel.includes(n.personaId))).toBe(true);
  });
});

describe("follow-ups", () => {
  const turn: VivaTurn = {
    id: "t2",
    kind: "main",
    personaId: "supervisor",
    question: "Why twenty farms?",
    cite: { from: "section", sectionId: "s2", quote: "Twenty farms were chosen at random" },
    by: "model",
    askedAt: "2026-12-22T09:00:00.000Z",
    answer: "Because twenty farms was what our budget allowed and the cooperative agreed to it.",
  };
  const session = { sections: SECTIONS, turns: [turn] };

  it("allows one per main question, up to the engine's cap, never after a pass or a one-liner", () => {
    expect(mayFollowUp(session, defence, "online", turn)).toBe(true);
    expect(mayFollowUp(session, defence, "online", { ...turn, kind: "follow-up" })).toBe(false);
    expect(mayFollowUp(session, defence, "online", { ...turn, answer: "Budget." })).toBe(false);
    expect(mayFollowUp(session, defence, "online", { ...turn, passed: true, answer: undefined })).toBe(false);
    const used = { turns: [turn, { ...turn, id: "t3", kind: "follow-up" as const }] };
    expect(mayFollowUp(used, defence, "local", turn)).toBe(false);
    expect(mayFollowUp(used, defence, "online", turn)).toBe(true);
  });

  it("keeps a follow-up that quotes the student's own words, and drops one that invents them", () => {
    const good = acceptFollowUp({ followUp: true, examiner: "external", quoteFrom: "answer", quote: "what our budget allowed", question: "Is a sample set by budget a fair one?" }, defence, session, turn);
    expect(good).toMatchObject({ personaId: "external", cite: { from: "answer", turnId: "t2" }, by: "model" });
    expect(acceptFollowUp({ followUp: true, quoteFrom: "answer", quote: "we asked the state ministry", question: "Why the ministry?" }, defence, session, turn)).toBeNull();
    expect(acceptFollowUp({ followUp: false }, defence, session, turn)).toBeNull();
    // It called the answer complete, so it has no reason to press.
    expect(acceptFollowUp({ answerIs: "complete", followUp: true, quoteFrom: "answer", quote: "what our budget allowed", question: "Why?" }, defence, session, turn)).toBeNull();
  });

  it("may quote the section the question was about instead", () => {
    const fromSource = acceptFollowUp({ followUp: true, quoteFrom: "source", quote: "daily water demand of one hectare", question: "How did you measure that demand?" }, defence, session, turn);
    expect(fromSource?.cite).toMatchObject({ from: "section", sectionId: "s2" });
  });
});

describe("persona prompts", () => {
  it("name every examiner on the panel with their focus, and only them", () => {
    const system = planSystem(defence);
    for (const id of defence.panel) expect(system).toContain(persona(id).focus);
    expect(system).not.toContain(persona("oral-examiner").name);
    expect(system).toMatch(/copied word for word/);
  });

  it("are gentler for secondary students and firm for university", () => {
    expect(followUpSystem(vivaKind("scholarship")!)).toMatch(/warm and encouraging/);
    expect(followUpSystem(defence)).toMatch(/firm but fair/);
  });

  it("ask for fixes in the document only when there is one", () => {
    expect(reportSystem(defence, true)).toMatch(/fix in the document/);
    expect(reportSystem(vivaKind("admission")!, false)).toMatch(/how the student answers/);
  });

  it("hand the model only the sections a panel questions, smaller for the local model", () => {
    const long = SECTIONS.map((s) => ({ ...s, text: s.text.repeat(200) }));
    expect(digest(long, "online")).not.toContain("References");
    expect(digest(long, "local").length).toBeLessThan(digest(long, "online").length);
  });
});

describe("reading a model's reply leniently", () => {
  it("finds an examiner by id, name or role, and nobody off the panel", async () => {
    const { examinerOf } = await import("./plan");
    expect(examinerOf("external", defence)).toBe("external");
    expect(examinerOf(persona("external").name, defence)).toBe("external");
    expect(examinerOf("industry assessor", defence)).toBe("industry");
    expect(examinerOf("principal", defence)).toBeNull();
    expect(examinerOf(undefined, defence)).toBeNull();
  });

  it("reads section ids written as S2 or [s2]", async () => {
    const { sectionIdOf } = await import("./grounding");
    expect(sectionIdOf("S2")).toBe("s2");
    expect(sectionIdOf("[s2]")).toBe("s2");
    expect(sectionIdOf(undefined)).toBe("");
  });

  it("accepts a quote shortened with an ellipsis when each piece is in the source, and tidies its quote marks", async () => {
    const { cleanQuote } = await import("./grounding");
    expect(isQuoted("Twenty farms were chosen … from the cooperative list", SECTIONS[1].text)).toBe(true);
    expect(isQuoted("Twenty farms were chosen ... from the state ministry list", SECTIONS[1].text)).toBe(false);
    expect(cleanQuote("“Twenty farms were chosen at random”")).toBe("Twenty farms were chosen at random");
  });
});
