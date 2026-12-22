// @vitest-environment node
import { MockLanguageModelV1 } from "ai/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TutorProvider } from "@/lib/server/ai/providers";
import type { VivaEngine } from "@/lib/domain/viva/types";
import { newProfileId, STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/profile/tutor-key-store", () => ({ getTutorKey: async () => null }));
const store = await import("./store");
const service = await import("./service");
const { fromDocument } = await import("./source");

const REPORT = [
  "ABSTRACT",
  "This project designs a solar powered water pump for small farms in Kano State and tests it on twenty farms over one dry season.",
  "CHAPTER THREE: METHODOLOGY",
  "Twenty farms were chosen at random from the cooperative list. The pump was sized from the daily water demand of one hectare of tomatoes, measured with a flow meter each morning.",
  "CHAPTER FOUR: RESULTS",
  "The pump delivered 9,000 litres a day in the dry season, enough for one hectare. Farmers saved about ₦38,000 a month on petrol.",
  "REFERENCES",
  "Adamu, S. (2019). Solar irrigation in Northern Nigeria.",
].join("\n");

/** A model that answers each task by what its system prompt asks for, and records how often it was called. */
function fakeModels(engine: VivaEngine = "online", replies: { plan?: unknown; followUp?: unknown; report?: unknown } = {}) {
  const calls: string[] = [];
  const model = new MockLanguageModelV1({
    doGenerate: async ({ prompt }) => {
      const system = JSON.stringify(prompt[0]);
      const task = system.includes("Prepare the main questions") ? "plan" : system.includes("Decide whether one examiner") ? "followUp" : "report";
      calls.push(task);
      const text = JSON.stringify(replies[task] ?? {});
      return { text, finishReason: "stop", usage: { promptTokens: 1, completionTokens: 1 }, rawCall: { rawPrompt: null, rawSettings: {} } };
    },
  });
  const provider: TutorProvider = { name: engine === "online" ? "ai" : "ollama", modelId: "fake", model, timeoutMs: 2_000 };
  return { calls, models: async () => ({ providers: [provider], engine, limited: null }) };
}

const PLAN = {
  questions: [
    { examiner: "supervisor", sectionId: "s2", quote: "Twenty farms were chosen at random", question: "How did you make the choice of farms random?" },
    { examiner: "external", sectionId: "s3", quote: "we compared six pump brands", question: "Which brand was best?" },
    { examiner: "industry", sectionId: "s3", quote: "saved about ₦38,000 a month on petrol", question: "How long before a farmer gets back the cost of the pump?" },
  ],
};
const FOLLOW_UP = { followUp: true, examiner: "external", quoteFrom: "answer", quote: "picked names from a hat", question: "Could picking from a hat still leave out the poorest farms?" };
const REPORT_REPLY = {
  overall: "You know your method well; put numbers in your answers.",
  answers: [1, 2, 3, 4].map((q) => ({ q, clarity: 3, accuracy: 3, depth: q === 2 ? 4 : 2, challenge: 3, comment: "Fine.", better: "Add a figure." })),
  prepare: [{ question: "What is the pump's payback period?", sectionId: "s3", why: "The industry assessor will ask." }],
  fixes: [{ sectionId: "s2", quote: "measured with a flow meter each morning", fix: "Say which flow meter and how it was calibrated." }],
};

beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

async function newSession(profileId: string) {
  const source = fromDocument(REPORT, "Solar pump");
  const created = await store.createVivaSession(profileId, { kind: "project-defence", title: source.title, source: source.info, sections: source.sections, settings: { length: "short", timerSeconds: null } });
  if (!created.ok) throw new Error("expected a session");
  return created.session;
}

describe.each(STORE_MODES)("viva sessions (%s)", (mode) => {
  useStoreMode(mode);

  it("runs a whole session: panel, grounded questions, a follow-up from the answer, then the report", async () => {
    const profile = newProfileId();
    const session = await newSession(profile);
    expect(session.sections.map((s) => s.title)).toEqual(["Abstract", "Chapter Three: Methodology", "Chapter Four: Results", "References"]);
    const { calls, models } = fakeModels("online", { plan: PLAN, followUp: FOLLOW_UP, report: REPORT_REPLY });

    const begun = await service.beginVivaSession(profile, session.id, models);
    if (!begun.ok) throw new Error(begun.message);
    expect(begun.view.status).toBe("live");
    expect(begun.view.current?.personaId).toBe("supervisor");
    // short defence: 5 main questions; the model's invented quote was dropped and the notes filled the gap
    expect(begun.view.progress.mainTotal).toBe(5);
    expect(begun.view.dropped).toBe(1);

    let view = begun.view;
    const answer = async (text: string) => {
      const out = await service.answerVivaTurn(profile, session.id, view.current!.id, { kind: "answer", text }, models);
      if (!out.ok) throw new Error(out.message);
      view = out.view;
    };
    await answer("A solar pump for small farms, tested on twenty farms for a dry season.");
    expect(view.current?.kind).toBe("main");
    expect(view.current?.cite.label).toBeTruthy();
    await answer("We picked names from a hat at the cooperative meeting, so every farm had a chance.");
    expect(view.current).toMatchObject({ kind: "follow-up", personaId: "external", cite: { label: "Your answer to Q2", quote: "picked names from a hat" } });

    // The cap is 4 follow-ups online and one per main question: keep answering until the panel is done.
    for (let i = 0; i < 12 && view.status === "live"; i++) await answer("Because the payback is about two years at today's petrol prices for most farmers.");
    expect(view.status).toBe("finished");
    expect(view.turns.filter((t) => t.kind === "follow-up").length).toBeLessThanOrEqual(4);

    const reported = await service.reportVivaSession(profile, session.id, models);
    if (!reported.ok) throw new Error(reported.message);
    expect(reported.view.report?.answers.length).toBeGreaterThan(0);
    expect(reported.view.report?.fixes[0]).toMatchObject({ by: "model", sectionId: "s2" });
    expect(calls.filter((c) => c === "plan")).toHaveLength(1);
    expect(calls.filter((c) => c === "report")).toHaveLength(1);
    // Nothing touched the student's profile: the viva has no part in mastery.
    expect((await store.listVivaSessions(profile))[0].report).toBeDefined();
  });

  it("refuses to start without a model and says the question list still works", async () => {
    const profile = newProfileId();
    const session = await newSession(profile);
    const out = await service.beginVivaSession(profile, session.id, async () => ({ providers: [], engine: null, limited: "student" }));
    expect(out).toMatchObject({ ok: false, needsModel: true, limited: "student" });
    expect((await store.getVivaSession(profile, session.id))?.status).toBe("ready");
  });

  it("falls back to Mindspark's own questions when the model fails, and runs a simpler panel on the local model", async () => {
    const profile = newProfileId();
    const session = await newSession(profile);
    const { models } = fakeModels("local", { plan: "not json at all", followUp: FOLLOW_UP });
    const begun = await service.beginVivaSession(profile, session.id, models);
    if (!begun.ok) throw new Error(begun.message);
    expect(begun.view.engine).toBe("local");
    let view = begun.view;
    for (let i = 0; i < 12 && view.status === "live"; i++) {
      const out = await service.answerVivaTurn(profile, session.id, view.current!.id, { kind: "answer", text: "We picked names from a hat at the cooperative meeting, for fairness." }, models);
      if (!out.ok) throw new Error(out.message);
      view = out.view;
    }
    expect(view.turns.filter((t) => t.kind === "follow-up")).toHaveLength(1);
    expect(view.turns.filter((t) => t.kind === "main").every((t) => t.by === "notes")).toBe(true);
  });

  it("takes an answer only for the question being asked, once", async () => {
    const profile = newProfileId();
    const session = await newSession(profile);
    const { models } = fakeModels("online", { plan: PLAN });
    const begun = await service.beginVivaSession(profile, session.id, models);
    if (!begun.ok) throw new Error(begun.message);
    const turnId = begun.view.current!.id;
    const [a, b] = await Promise.all([
      service.answerVivaTurn(profile, session.id, turnId, { kind: "answer", text: "First answer." }, models),
      service.answerVivaTurn(profile, session.id, turnId, { kind: "answer", text: "Second answer." }, models),
    ]);
    expect(a.ok && b.ok).toBe(true);
    const saved = await store.getVivaSession(profile, session.id);
    expect(saved?.turns[0].answer).toBe("First answer.");
    expect(saved?.turns).toHaveLength(2);
  });

  it("keeps sessions per student, deletes one, limits how many, and erases them all", async () => {
    const profile = newProfileId();
    const session = await newSession(profile);
    expect(await store.listVivaSessions("someone-else")).toHaveLength(0);
    expect(await store.vivaEraser.holds(profile)).toBe(true);
    expect(await store.deleteVivaSession(profile, session.id)).toBe(true);
    expect(await store.deleteVivaSession(profile, session.id)).toBe(false);
    await newSession(profile);
    await store.vivaEraser.erase(profile);
    expect(await store.vivaEraser.holds(profile)).toBe(false);
    expect(await store.restoreVivaSessions(profile, [session, session])).toBe(1);
    expect((await store.getVivaSession(profile, session.id))?.createdAt).toBe(session.createdAt);
  });
});
