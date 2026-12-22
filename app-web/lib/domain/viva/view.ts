import { vivaKind } from "./kinds";
import { persona } from "./personas";
import { progressOf, withinTime, type Progress } from "./flow";
import { secondsTaken } from "./report";
import type { PersonaId, VivaEngine, VivaKindId, VivaReport, VivaSession, VivaStatus, VivaTurn } from "./types";

/**
 * The only shape of a session that reaches the browser. The plan (questions not yet asked) stays on the server, and
 * the document's text is not sent again: a question carries its section's title and the quoted words only.
 */
export interface CiteView {
  /** "§ Methodology", or "Your answer to Q2". */
  label: string;
  sectionId?: string;
  quote?: string;
  /** The question is about one of the student's own answers. */
  answerOf?: number;
}

export interface TurnView {
  id: string;
  number: number;
  personaId: PersonaId;
  kind: VivaTurn["kind"];
  question: string;
  cite: CiteView;
  by: VivaTurn["by"];
  askedAt: string;
  answer?: string;
  passed?: boolean;
  seconds: number | null;
  overTime: boolean;
}

export interface SessionView {
  id: string;
  kind: VivaKindId;
  kindTitle: string;
  title: string;
  status: VivaStatus;
  engine: VivaEngine | null;
  timerSeconds: number | null;
  createdAt: string;
  turns: TurnView[];
  current: TurnView | null;
  progress: Progress;
  sections: Array<{ id: string; title: string; askable: boolean; cited: boolean }>;
  dropped: number;
  report: VivaReport | null;
}

export function citeView(turn: Pick<VivaTurn, "cite">, session: Pick<VivaSession, "sections" | "turns">): CiteView {
  const { cite } = turn;
  if (cite.from === "answer") {
    const at = session.turns.findIndex((t) => t.id === cite.turnId);
    return { label: `Your answer to Q${at + 1}`, quote: cite.quote, answerOf: at + 1 };
  }
  const section = session.sections.find((s) => s.id === cite.sectionId);
  return { label: section?.title ?? "Your source", sectionId: cite.sectionId, ...(cite.from === "section" ? { quote: cite.quote } : {}) };
}

export function toTurnView(turn: VivaTurn, index: number, session: VivaSession): TurnView {
  return {
    id: turn.id,
    number: index + 1,
    personaId: turn.personaId,
    kind: turn.kind,
    question: turn.question,
    cite: citeView(turn, session),
    by: turn.by,
    askedAt: turn.askedAt,
    ...(turn.answer !== undefined ? { answer: turn.answer } : {}),
    ...(turn.passed ? { passed: true } : {}),
    seconds: secondsTaken(turn),
    overTime: !withinTime(turn, session.settings.timerSeconds),
  };
}

export function toSessionView(session: VivaSession): SessionView {
  const turns = session.turns.map((t, i) => toTurnView(t, i, session));
  const last = turns.at(-1);
  const current = session.status === "live" && last && last.answer === undefined && !last.passed ? last : null;
  const cited = new Set(session.turns.flatMap((t) => (t.cite.from === "answer" ? [] : [t.cite.sectionId])));
  return {
    id: session.id,
    kind: session.kind,
    kindTitle: vivaKind(session.kind)?.title ?? "Practice session",
    title: session.title,
    status: session.status,
    engine: session.engine ?? null,
    timerSeconds: session.settings.timerSeconds,
    createdAt: session.createdAt,
    turns,
    current,
    progress: progressOf(session),
    sections: session.sections.map((s) => ({ id: s.id, title: s.title, askable: s.askable, cited: cited.has(s.id) })),
    dropped: session.dropped,
    report: session.report ?? null,
  };
}

/** The examiner as the page shows them. */
export function personaView(id: PersonaId) {
  const p = persona(id);
  return { id: p.id, name: p.name, role: p.role, listensFor: p.listensFor };
}
