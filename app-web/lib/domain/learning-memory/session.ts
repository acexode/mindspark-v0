import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { dayOf } from "./dates";
import { HELP_STRATEGIES, type HelpedFact, type HelpStrategy, type LastSession, type MemoryCatalogue, type StillToExplain } from "./types";

/** A right answer this soon after a tutor turn on the same subtopic counts as the help having worked. */
export const HELPED_WITHIN_MS = 2 * 60 * 60 * 1000;
/** Teach Me Back coverage at or above this is a full explanation: nothing left to explain. */
export const EXPLAINED_AT = 80;
/** Below this share of right answers, last session's questions were tricky. */
const ROUGH_ACCURACY = 0.5;

const MAX_HELPED = 3;
const MAX_TO_EXPLAIN = 3;
const MAX_POINTS = 2;

const isStrategy = (mode: string): mode is HelpStrategy => (HELP_STRATEGIES as readonly string[]).includes(mode);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "Losing or flipping a minus sign" reads mid-sentence as "losing or flipping a minus sign". */
export function midSentence(text: string): string {
  return /^[A-Z][a-z]/.test(text) ? text[0]!.toLowerCase() + text.slice(1) : text;
}

/** The help an event was, if it was any: a tutor turn with a named strategy, or a worked example gone through to the end. */
function helpIn(event: EvidenceEvent): { sub: string; strategy: HelpStrategy } | null {
  if (event.k === "worked-example" && event.act === "end") return { sub: event.sub, strategy: "worked-example" };
  return event.k === "tutor" && event.sub && isStrategy(event.mode) ? { sub: event.sub, strategy: event.mode } : null;
}

/** Help, then a right answer on that subtopic within two hours. */
export function deriveHelped(events: readonly EvidenceEvent[], catalogue: MemoryCatalogue): HelpedFact[] {
  const latest = new Map<string, HelpedFact>();
  events.forEach((event, index) => {
    const help = helpIn(event);
    if (!help) return;
    const { sub, strategy } = help;
    const until = new Date(Date.parse(event.at) + HELPED_WITHIN_MS).toISOString();
    // Events are oldest first, so the search stops at the first one past the two hours.
    let worked = false;
    for (let i = index + 1; i < events.length && events[i]!.at <= until; i++) {
      const e = events[i]!;
      if (e.k === "answer" && e.sub === sub && e.ok) {
        worked = true;
        break;
      }
    }
    if (!worked) return;
    const name = catalogue.subtopicName(sub);
    if (!name) return;
    latest.set(`${sub}:${strategy}`, { subtopicId: sub, name, strategy, on: dayOf(event.at) });
  });
  return [...latest.values()].sort((a, b) => b.on.localeCompare(a.on)).slice(0, MAX_HELPED);
}

/** The latest Teach Me Back per subtopic, when it left key points out. A later full explanation clears it. */
export function deriveStillToExplain(events: readonly EvidenceEvent[], catalogue: MemoryCatalogue): StillToExplain[] {
  const latest = new Map<string, Extract<EvidenceEvent, { k: "teachback" }>>();
  for (const event of events) if (event.k === "teachback") latest.set(event.sub, event);

  const facts: StillToExplain[] = [];
  for (const event of [...latest.values()].reverse()) {
    if (event.score >= EXPLAINED_AT || event.missing.length === 0) continue;
    const name = catalogue.subtopicName(event.sub);
    const points = event.missing
      .map((id) => catalogue.keyPointText(event.sub, id))
      .filter((text): text is string => Boolean(text))
      .slice(0, MAX_POINTS);
    if (!name || points.length === 0) continue;
    facts.push({ subtopicId: event.sub, name, points, coverage: Math.round(event.score), on: dayOf(event.at) });
  }
  return facts.sort((a, b) => b.on.localeCompare(a.on)).slice(0, MAX_TO_EXPLAIN);
}

type SessionEvent = Extract<EvidenceEvent, { k: "answer" | "lesson" | "teachback" }> | (Extract<EvidenceEvent, { k: "tutor" }> & { sub: string });

function sessionSubtopic(event: EvidenceEvent): event is SessionEvent {
  return event.k === "answer" || event.k === "lesson" || event.k === "teachback" || (event.k === "tutor" && Boolean(event.sub));
}

/**
 * The most recent day of study, and the subtopic most of it went on (the latest, on a tie). The note and the
 * tricky part are built here from the events, never from anything a model wrote.
 */
export function deriveLastSession(events: readonly EvidenceEvent[], catalogue: MemoryCatalogue): LastSession | undefined {
  const studied = events.filter(sessionSubtopic);
  const last = studied[studied.length - 1];
  if (!last) return undefined;
  const on = dayOf(last.at);
  const day = studied.filter((e) => dayOf(e.at) === on);

  const counts = new Map<string, { n: number; at: string }>();
  for (const event of day) counts.set(event.sub, { n: (counts.get(event.sub)?.n ?? 0) + 1, at: event.at });
  const [subtopicId] = [...counts].sort((a, b) => b[1].n - a[1].n || b[1].at.localeCompare(a[1].at))[0]!;
  const name = catalogue.subtopicName(subtopicId);
  if (!name) return undefined;

  const mine = day.filter((e) => e.sub === subtopicId);
  const answers = mine.filter((e) => e.k === "answer");
  const right = answers.filter((e) => e.ok).length;
  const teach = mine.filter((e) => e.k === "teachback").pop();

  let note: string;
  if (answers.length > 0) note = `You answered ${plural(answers.length, "question")} and got ${right} right.`;
  else if (teach) note = `You explained it in your own words and covered ${Math.round(teach.score)}% of the key points.`;
  else if (mine.some((e) => e.k === "lesson")) note = "You read the lesson.";
  else note = "You asked the tutor about it.";

  let tricky: string | undefined;
  for (const answer of [...answers].reverse()) {
    const id = !answer.ok && answer.opt ? catalogue.misconceptionFor(answer.q, answer.opt) : null;
    const named = id ? catalogue.misconceptionName(id) : null;
    if (named) {
      tricky = midSentence(named);
      break;
    }
  }
  if (!tricky && teach && teach.score < EXPLAINED_AT) {
    const point = teach.missing.map((id) => catalogue.keyPointText(subtopicId, id)).find(Boolean);
    if (point) tricky = midSentence(point);
  }
  if (!tricky && answers.length >= 2 && right / answers.length < ROUGH_ACCURACY) tricky = "some of the questions";

  return { on, subtopicId, name, note, ...(tricky ? { tricky } : {}) };
}
