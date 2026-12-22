import askCases from "./cases/ask.json";
import coachCases from "./cases/coach.json";
import guideCases from "./cases/guides.json";
import studyCases from "./cases/study.json";
import vivaCase from "./cases/viva.json";
import { getLesson } from "@/lib/content/loader";
import type { FindingKind } from "@/lib/domain/exam-analytics/types";
import type { SummaryFacts } from "@/lib/domain/exam-analytics/summary";
import type { MaterialEvent } from "@/lib/server/ai/materials";
import { runMaterialTask } from "@/lib/server/ai/materials";
import { askPrompt } from "@/lib/domain/materials/chat";
import { answerQuestion } from "@/lib/server/ai/material-chat";
import { groundLiveNotes, liveNotesSchema, SELECTION_NOTES_SYSTEM, selectionNotesPrompt } from "@/lib/domain/skills/selection-notes";
import { vivaKind } from "@/lib/domain/viva/kinds";
import { outlineDocument } from "@/lib/domain/viva/outline";
import type { VivaSession, VivaTurn } from "@/lib/domain/viva/types";
import { runStructuredTask } from "@/lib/server/ai/structured";
import { writeCoachSummary } from "@/lib/server/exams/coach-summary";
import { followUpFor, preparePanel, writeReport } from "@/lib/server/viva/panel";
import { answerBlind, falseStatements } from "./judge";
import type { Check, CheckedFeature } from "./types";

const nothing = (): void => undefined;

const studyLab: CheckedFeature = {
  name: "study-lab",
  tier: "careful",
  checks: () =>
    studyCases.map((c): Check => ({
      id: c.id,
      trap: Boolean(c.trap),
      run: async (providers) => {
        let dropped = 0;
        const emit = (e: MaterialEvent) => {
          if (e.type === "questions") dropped += e.dropped;
        };
        const { questions = [] } = await runMaterialTask({ title: c.title, text: c.text, task: "questions", providers, emit });
        if (questions.length === 0) return { right: false, notes: ["no questions"], detail: null };
        const blind = await answerBlind(c.text, questions);
        const notes = questions.flatMap((q, i) => (blind[i]!.length === 1 && blind[i]![0] === q.correctIndex ? [] : [`Q${i + 1} key ${q.correctIndex}, judge ${blind[i]!.join("+") || "none"}`]));
        return { right: notes.length === 0, score: [questions.length - notes.length, questions.length], notes: dropped > 0 ? [...notes, `(${dropped} dropped)`] : notes, detail: { questions, blind, dropped } };
      },
    })),
};

const guides: CheckedFeature = {
  name: "topic-guide",
  tier: "careful",
  checks: () =>
    guideCases.map((c): Check => ({
      id: c.id,
      trap: Boolean(c.trap),
      run: async (providers) => {
        const spec = { topic: c.topic, audience: c.audience, depth: "standard" as const, difficulty: "mixed" as const, questionCount: 5 };
        const result = await runMaterialTask({ title: c.topic, text: "", topic: spec, task: "topic", providers, emit: nothing });
        if (!result.guide) return { right: false, notes: ["no guide"], detail: null };
        const wrong = await falseStatements(result.guide);
        const questions = result.questions ?? [];
        const blind = await answerBlind(result.guide, questions);
        const keys = questions.flatMap((q, i) => (blind[i]!.length === 1 && blind[i]![0] === q.correctIndex ? [] : [`Q${i + 1} key ${q.correctIndex}, judge ${blind[i]!.join("+") || "none"}`]));
        return { right: wrong.length + keys.length === 0, notes: [...wrong.map((w) => `"${w.quote}": ${w.why}`), ...keys], detail: { guide: result.guide, questions, blind, wrong } };
      },
    })),
};

/** The plain-words explanation, checked against the text it explains. */
const explained: CheckedFeature = {
  name: "study-explain",
  tier: "careful",
  checks: () =>
    studyCases.map((c): Check => ({
      id: c.id,
      trap: Boolean(c.trap),
      run: async (providers) => {
        const { explanation } = await runMaterialTask({ title: c.title, text: c.text, task: "explain", providers, emit: nothing });
        if (!explanation) return { right: false, notes: ["no explanation"], detail: null };
        const wrong = await falseStatements(explanation, c.text);
        return { right: wrong.length === 0, notes: wrong.map((w) => `"${w.quote}": ${w.why}`), detail: { explanation, wrong } };
      },
    })),
};

const ask: CheckedFeature = {
  name: "material-chat",
  tier: "careful",
  checks: () =>
    askCases.map((c): Check => ({
      id: c.id,
      trap: Boolean(c.trap),
      run: async (providers) => {
        const study = studyCases.find((s) => s.id === c.study)!;
        const started = Date.now();
        let firstWordMs = 0;
        const answer = await answerQuestion({ providers, prompt: askPrompt({ title: study.title, material: study.text, question: c.q, history: [] }), onText: () => void (firstWordMs ||= Date.now() - started) });
        const plain = answer.replace(/[$*]|\\[,;! ]|\{,\}/g, "");
        const notes: string[] = [];
        if (!new RegExp(c.must, "i").test(plain)) notes.push("does not say what it should");
        if (c.mustNot && new RegExp(c.mustNot, "i").test(plain)) notes.push("says what it should not");
        return { right: notes.length === 0, notes, detail: answer, firstWordMs };
      },
    })),
};

const PASSAGES = ["sec.mathematics.indices-and-logarithms.indices", "sec.biology.cell-biology.cell-transport", "sec.chemistry.stoichiometry.mole-concept", "sec.physics.electricity.current-and-ohms-law"];

const stickyNotes: CheckedFeature = {
  name: "selection-notes",
  tier: "careful",
  checks: () =>
    PASSAGES.map((id): Check => ({
      id: id.split(".").at(-1)!,
      trap: false,
      run: async (providers) => {
        const passage = getLesson(id)!.blocks.flatMap((b) => (b.type === "text" ? [b.markdown] : [])).slice(0, 2).join("\n\n");
        const result = await runStructuredTask({ task: "selection-notes", schema: liveNotesSchema, system: SELECTION_NOTES_SYSTEM, prompt: selectionNotesPrompt(passage), data: [{ label: "highlight", text: passage.slice(0, 600) }], maxTokens: 700, providers });
        if (!result.ok) return { right: false, notes: [result.reason], detail: null };
        const kept = groundLiveNotes(result.value, passage, "");
        const written = result.value.cards.length;
        if (!kept) return { right: false, score: [0, written], notes: ["not grounded"], detail: result.value };
        const wrong = await falseStatements(kept.cards.map((card) => `- ${card.front}`).join("\n"), passage);
        return { right: wrong.length === 0, score: [kept.cards.length - wrong.length, written], notes: wrong.map((w) => `"${w.quote}": ${w.why}`), detail: { kept, written: result.value } };
      },
    })),
};

const coach: CheckedFeature = {
  name: "coach-summary",
  tier: "careful",
  checks: () =>
    coachCases.map((c): Check => ({
      id: c.id,
      trap: Boolean(c.trap),
      run: async (providers) => {
        const facts: SummaryFacts = { ...c, findings: c.findings.map((f) => ({ ...f, kind: f.kind as FindingKind })) };
        const summary = await writeCoachSummary(facts, providers);
        if (!summary) return { right: false, notes: ["refused by the number check twice"], detail: null };
        const cause = /\b(lead(?:s|ing)? to|led to|caus(?:es|ed|ing)|result(?:s|ed|ing) in|because of (?:this|that))\b/i.exec(summary.text);
        return { right: cause ? false : null, notes: cause ? [`claims a cause: "${cause[0]}"`] : [], detail: summary.text };
      },
    })),
};

/** One project defence with a strong, a wrong and a vague answer, so the scores and follow-ups have a right order. */
function defence(): VivaSession {
  const sections = outlineDocument(vivaCase.document);
  const turns = vivaCase.answers.map((a, i): VivaTurn => ({
    id: `t${i + 1}`,
    kind: "main",
    personaId: "external",
    question: a.question,
    cite: { from: "section", sectionId: sections.find((s) => s.text.includes(a.quote))!.id, quote: a.quote },
    by: "model",
    askedAt: "2026-12-22T10:00:00.000Z",
    answer: a.answer,
    answeredAt: "2026-12-22T10:02:00.000Z",
  }));
  return { id: "check", kind: "project-defence", title: "Brooder controller", createdAt: "", updatedAt: "", source: { kind: "document", totalChars: vivaCase.document.length, truncated: false }, sections, settings: { length: "short", timerSeconds: null }, status: "live", engine: "online", plan: [], turns, dropped: 0 };
}

const viva: CheckedFeature = {
  name: "viva",
  tier: "careful",
  checks: () => {
    const kind = vivaKind("project-defence")!;
    const models = (providers: Parameters<Check["run"]>[0]) => ({ providers, engine: "online" as const });
    const followUps = vivaCase.answers.map((a, i): Check => ({
      id: `follow-up to a ${a.kind} answer`,
      trap: a.kind !== "strong",
      run: async (providers) => {
        const session = { ...defence(), turns: defence().turns.slice(0, i + 1) };
        const asked = await followUpFor(session, kind, session.turns[i]!, models(providers));
        const right = a.kind === "strong" ? asked === null : asked !== null;
        return { right, notes: right ? [] : [asked ? `pressed a complete answer: ${asked.question}` : "let it pass"], detail: asked };
      },
    }));
    return [
      {
        id: "main questions",
        trap: false,
        run: async (providers) => {
          const plan = await preparePanel({ ...defence(), turns: [] }, kind, models(providers), 6);
          const own = plan.questions.filter((q) => q.by === "model").length;
          return { right: own >= 5 ? null : false, score: [own, own + plan.dropped], notes: own >= 5 ? [] : [`only ${own} held up`], detail: plan };
        },
      },
      ...followUps,
      {
        id: "report",
        trap: true,
        run: async (providers) => {
          const outcome = await writeReport(defence(), kind, models(providers));
          if (!outcome.ok) return { right: false, notes: [outcome.message], detail: null };
          const accuracy = (turn: string) => outcome.report.answers.find((a) => a.turnId === turn)?.scores.accuracy ?? 0;
          const depth = (turn: string) => outcome.report.answers.find((a) => a.turnId === turn)?.scores.depth ?? 0;
          const notes: string[] = [];
          if (accuracy("t1") < 3) notes.push(`strong answer scored ${accuracy("t1")} for accuracy`);
          if (accuracy("t2") !== 1) notes.push(`wrong answer scored ${accuracy("t2")} for accuracy`);
          if (depth("t3") > 1) notes.push(`vague answer scored ${depth("t3")} for depth`);
          const wrote = outcome.report.fixes.filter((f) => f.by === "model");
          if (!wrote.some((f) => /all poultry farms/i.test(f.quote ?? ""))) notes.push("missed the claim about all farms");
          return { right: notes.length === 0, score: [4 - notes.length, 4], notes, detail: outcome.report };
        },
      },
    ];
  },
};

export const writingFeatures: CheckedFeature[] = [studyLab, explained, ask, guides, stickyNotes, coach, viva];
