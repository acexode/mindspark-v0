import { evidenceEventSchema, type AnswerEvent, type AnswerSource, type EvidenceEvent, type EvidenceQuery } from "./types";

/** One event as one line of the log, newline included. Throws on an event that does not match the schema. */
export function serialiseEvent(event: EvidenceEvent): string {
  return `${JSON.stringify(evidenceEventSchema.parse(event))}\n`;
}

export interface ParsedLog {
  events: EvidenceEvent[];
  /** 1-based line numbers that were skipped because they were not valid events. Reported, never fatal. */
  corrupt: number[];
}

/**
 * Whether a parsed line could match the query's time and kinds, checked before the (much slower) schema check, so
 * a read of the last few months does not validate years of events. Anything odd is let through to the schema.
 */
function mayMatch(value: unknown, since: string | undefined, kinds: ReadonlySet<string> | null): boolean {
  if (!value || typeof value !== "object") return true;
  const { at, k } = value as { at?: unknown; k?: unknown };
  if (since !== undefined && typeof at === "string" && at < since) return false;
  if (kinds !== null && typeof k === "string" && !kinds.has(k)) return false;
  return true;
}

/**
 * Reads a whole log. Blank lines are ignored; a line that is not JSON or not a known event is skipped and listed.
 * With a query, lines plainly outside its time or kinds are dropped before validation (still call `filterEvents`).
 */
export function parseLog(text: string, query: Pick<EvidenceQuery, "since" | "kinds"> = {}): ParsedLog {
  const kinds = query.kinds ? new Set<string>(query.kinds) : null;
  const events: EvidenceEvent[] = [];
  const corrupt: number[] = [];
  text.split("\n").forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      corrupt.push(index + 1);
      return;
    }
    if (!mayMatch(value, query.since, kinds)) return;
    const parsed = evidenceEventSchema.safeParse(value);
    if (parsed.success) events.push(parsed.data);
    else corrupt.push(index + 1);
  });
  return { events, corrupt };
}

/** The subtopic or catalogue id an event is about, from which its subject can be read. */
function subjectKey(event: EvidenceEvent): string | undefined {
  if (event.k === "misconception") return event.id;
  if ("sub" in event) return event.sub;
  return undefined;
}

/** Ids are dotted and start with the subject id ("sec.mathematics.algebra..."), so the subject is a prefix. */
export function belongsToSubject(event: EvidenceEvent, subjectId: string): boolean {
  const key = subjectKey(event);
  return key !== undefined && key.startsWith(`${subjectId}.`);
}

export function filterEvents(events: readonly EvidenceEvent[], query: EvidenceQuery = {}): EvidenceEvent[] {
  const kinds = query.kinds ? new Set(query.kinds) : null;
  return events.filter(
    (event) =>
      (query.since === undefined || event.at >= query.since) &&
      (kinds === null || kinds.has(event.k)) &&
      (query.subjectId === undefined || belongsToSubject(event, query.subjectId)),
  );
}

const MAX_MS = 6 * 60 * 60 * 1000;

/** A whole, non-negative number from something the browser sent, or nothing. */
function wholeOrNothing(value: unknown, max: number): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return undefined;
  return Math.min(Math.round(value), max);
}

export interface AnswerFacts {
  questionId: string;
  subtopicId: string;
  correct: boolean;
  src: AnswerSource;
  /** The option the student chose. Anything that is not an option id (a typed value, a blank) is left out. */
  optionId?: string;
  ms?: unknown;
  hints?: unknown;
  tries?: unknown;
  /** How sure the student said they were. Validated by the action before it gets here; anything else is dropped. */
  conf?: unknown;
  at?: Date;
}

/** Builds the one answer event a graded answer produces. Values that came from the browser are cleaned here. */
export function answerEvent(facts: AnswerFacts): AnswerEvent {
  const ms = wholeOrNothing(facts.ms, MAX_MS);
  const hints = wholeOrNothing(facts.hints, 100);
  const tries = wholeOrNothing(facts.tries, 100);
  return {
    k: "answer",
    at: (facts.at ?? new Date()).toISOString(),
    q: facts.questionId,
    sub: facts.subtopicId,
    ok: facts.correct,
    ...(facts.optionId && /^[a-h]$/.test(facts.optionId) ? { opt: facts.optionId } : {}),
    src: facts.src,
    ...(facts.conf === 1 || facts.conf === 2 || facts.conf === 3 ? { conf: facts.conf } : {}),
    ...(ms !== undefined ? { ms } : {}),
    ...(hints ? { hints } : {}),
    ...(tries ? { tries } : {}),
  };
}
