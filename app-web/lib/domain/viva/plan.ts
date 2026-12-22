import { z } from "zod";
import { checkCitation, questionKey, sectionIdOf } from "./grounding";
import { persona } from "./personas";
import { likelyQuestions, openingQuestion } from "./panel-notes";
import type { PersonaId, PlannedQuestion, VivaKind, VivaSection } from "./types";

/**
 * The panel's main questions for one session: the model's, each checked against the source and dropped when its
 * quote is not there, topped up from Mindspark's own notes when too few survive. Pure.
 */
const MAX_QUESTION_CHARS = 400;

export const planReplySchema = z.object({
  questions: z
    .array(
      z.object({
        examiner: z.string().max(40),
        sectionId: z.string().max(10),
        quote: z.string().max(400),
        question: z.string().min(8).max(MAX_QUESTION_CHARS * 2),
      }),
    )
    .max(20),
});
export type PlanReply = z.infer<typeof planReplySchema>;

export interface PlanResult {
  /** In the order they will be asked (the opening question is not among them). */
  questions: PlannedQuestion[];
  /** Model questions dropped for not quoting the source (or for naming an examiner not on the panel). */
  dropped: number;
}

/** The examiner a model named: by id, or by the name or role it was shown ("Dr Funmi Adebayo", "External examiner"). */
export function examinerOf(raw: string | undefined, kind: Pick<VivaKind, "panel">): PersonaId | null {
  const said = (raw ?? "").trim().toLowerCase().replace(/^"|"$/g, "");
  if (!said) return null;
  return (
    kind.panel.find((id) => id === said) ??
    kind.panel.find((id) => {
      const p = persona(id);
      return said.includes(p.name.toLowerCase()) || said.includes(p.role.toLowerCase()) || p.name.toLowerCase().includes(said);
    }) ??
    null
  );
}

const tidy = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, MAX_QUESTION_CHARS);

/** The model's questions that hold up: an examiner on the panel, a real section, a quote found in it, not a repeat. */
export function acceptPlan(reply: PlanReply | null, kind: VivaKind, sections: readonly VivaSection[]): { kept: PlannedQuestion[]; dropped: number } {
  const kept: PlannedQuestion[] = [];
  const seen = new Set<string>();
  let dropped = 0;
  for (const item of reply?.questions ?? []) {
    const personaId = examinerOf(item.examiner, kind);
    const cite = checkCitation({ from: "section", sectionId: sectionIdOf(item.sectionId), quote: item.quote }, sections);
    const key = questionKey(item.question);
    if (!personaId || !cite || !key || seen.has(key)) {
      dropped++;
      continue;
    }
    seen.add(key);
    kept.push({ personaId, question: tidy(item.question), cite, by: "model" });
  }
  return { kept, dropped };
}

/** Shares questions round the panel so no examiner asks twice in a row while another waits, keeping each one's order. */
export function interleave(questions: readonly PlannedQuestion[], panel: readonly PersonaId[]): PlannedQuestion[] {
  const queues = new Map<PersonaId, PlannedQuestion[]>(panel.map((p) => [p, questions.filter((q) => q.personaId === p)]));
  const out: PlannedQuestion[] = [];
  // The chair opens the session, so the next examiner starts.
  let at = panel.length > 1 ? 1 : 0;
  while (out.length < questions.length) {
    const queue = queues.get(panel[at % panel.length]);
    const next = queue?.shift();
    if (next) out.push(next);
    at++;
  }
  return out;
}

/**
 * The questions after the opening one: `count - 1` of them, the model's first, then Mindspark's notes on sections
 * the model left alone, then any notes at all. Spread round the panel.
 */
export function buildPlan(reply: PlanReply | null, kind: VivaKind, sections: readonly VivaSection[], count: number): PlanResult {
  const wanted = Math.max(0, count - 1);
  const { kept, dropped } = acceptPlan(reply, kind, sections);
  const chosen = kept.slice(0, wanted);
  if (chosen.length < wanted) {
    const covered = new Set(chosen.map((q) => (q.cite.from === "answer" ? "" : q.cite.sectionId)));
    const notes = likelyQuestions(kind, sections);
    const fresh = [...notes.filter((n) => n.cite.from !== "answer" && !covered.has(n.cite.sectionId)), ...notes];
    const seen = new Set(chosen.map((q) => questionKey(q.question)));
    for (const note of fresh) {
      if (chosen.length >= wanted) break;
      const key = questionKey(note.question);
      if (seen.has(key)) continue;
      seen.add(key);
      chosen.push(note);
    }
  }
  return { questions: interleave(chosen, kind.panel), dropped };
}

export { openingQuestion };
