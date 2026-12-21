import type { AnswerEvent, EvidenceEvent } from "@/lib/domain/evidence/types";
import type { MasteryMap } from "@/lib/domain/mastery/mastery";
import type { MisconceptionMap } from "@/lib/domain/misconceptions/types";
import { addDays } from "@/lib/domain/planner/dates";
import type { ExamTarget, LearningGoal } from "@/lib/domain/student/types";
import { dayOf } from "./dates";
import { factKey } from "./keys";
import { deriveHelped, deriveLastSession, deriveStillToExplain } from "./session";
import { EMPTY_STORED_MEMORY, type LearningMemory, type MemoryCatalogue, type MisconceptionFact, type StoredMemory, type Struggle } from "./types";

/** How far back memory looks for struggles and mistake patterns. Older trouble has had time to be put right. */
export const WINDOW_DAYS = 30;
/** A struggle: at least this many wrong among the subtopic's most recent answers... */
export const STRUGGLE_MIN_WRONG = 3;
/** ...counted over this many answers. */
export const STRUGGLE_RECENT = 6;
/** Or, from mastery: still below this score... */
export const STRUGGLE_LOW_SCORE = 40;
/** ...after at least this many answers. */
export const STRUGGLE_MIN_EVIDENCE = 8;
/** A mistake pattern is remembered once it shows up on this many different questions (as in plan 3.2). */
export const MISCONCEPTION_MIN_QUESTIONS = 2;

const MAX_STRUGGLES = 4;
const MAX_MISCONCEPTIONS = 3;

export interface MemoryProfile {
  memory?: StoredMemory;
  mastery: MasteryMap;
  goal: LearningGoal;
  examTargets: ExamTarget[];
  educationLevel: "secondary" | "undergraduate";
  /** The misconception check's statuses (plan 3.2). Where one exists it decides; otherwise memory infers from answers. */
  misconceptions?: MisconceptionMap;
}

/** Onboarding's goal is the first entry in the list, in words the student would use. */
export function onboardingGoalText(profile: Pick<MemoryProfile, "goal" | "examTargets" | "educationLevel">): string {
  const exams = profile.examTargets.filter((t) => t !== "none");
  switch (profile.goal) {
    case "exam":
      return exams.length > 0 ? `Prepare for ${exams.join(" and ")}` : "Prepare for my exams";
    case "foundations":
      return "Build strong foundations";
    case "research":
      return "Go deeper for research";
    default:
      return profile.educationLevel === "undergraduate" ? "Do better in my courses" : "Do better in school";
  }
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function deriveStruggles(answers: readonly AnswerEvent[], mastery: MasteryMap, since: string, catalogue: MemoryCatalogue): Struggle[] {
  const bySub = new Map<string, AnswerEvent[]>();
  for (const answer of answers) {
    const list = bySub.get(answer.sub);
    if (list) list.push(answer);
    else bySub.set(answer.sub, [answer]);
  }

  const found: Array<Struggle & { last: string }> = [];
  for (const [subtopicId, list] of bySub) {
    const recent = list.slice(-STRUGGLE_RECENT);
    const wrong = recent.filter((a) => !a.ok);
    // Two right in a row at the end is recovery: the trouble is behind them.
    const recovered = recent.length >= 2 && recent.slice(-2).every((a) => a.ok);
    if (wrong.length < STRUGGLE_MIN_WRONG || recovered) continue;
    const name = catalogue.subtopicName(subtopicId);
    if (!name) continue;
    found.push({
      subtopicId,
      name,
      since: dayOf(wrong[0]!.at),
      reason: `${wrong.length} of your last ${plural(recent.length, "answer")} here were wrong`,
      last: list[list.length - 1]!.at,
    });
  }

  for (const record of Object.values(mastery)) {
    if (bySub.has(record.subtopicId) || !record.lastPractisedAt || record.lastPractisedAt < since) continue;
    if (record.score >= STRUGGLE_LOW_SCORE || record.evidenceCount < STRUGGLE_MIN_EVIDENCE) continue;
    const name = catalogue.subtopicName(record.subtopicId);
    if (!name) continue;
    found.push({
      subtopicId: record.subtopicId,
      name,
      since: dayOf(record.lastPractisedAt),
      reason: `still under ${STRUGGLE_LOW_SCORE}% mastery after ${plural(record.evidenceCount, "answer")}`,
      last: record.lastPractisedAt,
    });
  }

  return found
    .sort((a, b) => b.last.localeCompare(a.last))
    .map((s) => ({ subtopicId: s.subtopicId, name: s.name, since: s.since, reason: s.reason }));
}

/** Statuses that mean "still a pattern": remembered as a fact. Dismissed and resolved ones are not. */
const OPEN_STATUSES = new Set(["suspected", "checking", "confirmed"]);

/**
 * Mistake patterns. Where the misconception check has a status for one, that status decides (any status at all,
 * even a single `noticed` slip, which is not yet a pattern). Where there is none (older evidence, or a catalogue
 * the check has not seen yet), memory infers a pattern from the answers as before: two different questions in the
 * window. Facts from before "Forget everything" are left out either way.
 */
function deriveMisconceptions(
  events: readonly EvidenceEvent[],
  catalogue: MemoryCatalogue,
  states: MisconceptionMap,
  forgotAt: string,
): MisconceptionFact[] {
  const fromStates: Array<MisconceptionFact & { at: string }> = [];
  for (const [id, state] of Object.entries(states)) {
    if (!OPEN_STATUSES.has(state.status) || state.since < forgotAt.slice(0, 10)) continue;
    const name = catalogue.misconceptionName(id);
    const on = [state.since, ...state.hits.map((h) => h.on)].sort().at(-1)!;
    if (name) fromStates.push({ id, name, on, at: on });
  }

  const hits = new Map<string, { questions: Set<string>; on: string; flagged: boolean }>();
  const resolved = new Map<string, string>();
  for (const event of events) {
    if (event.k === "answer" && !event.ok && event.opt) {
      const id = catalogue.misconceptionFor(event.q, event.opt);
      if (!id || states[id]) continue;
      const entry = hits.get(id) ?? { questions: new Set<string>(), on: event.at, flagged: false };
      entry.questions.add(event.q);
      entry.on = event.at;
      hits.set(id, entry);
    } else if (event.k === "misconception") {
      if (states[event.id]) continue;
      if (event.status === "resolved" || event.status === "dismissed") resolved.set(event.id, event.at);
      else hits.set(event.id, { questions: hits.get(event.id)?.questions ?? new Set<string>(), on: event.at, flagged: true });
    }
  }
  const facts: Array<MisconceptionFact & { at: string }> = [...fromStates];
  for (const [id, { questions, on, flagged }] of hits) {
    // A status from the misconception check counts on its own; otherwise it takes two different questions.
    if (!flagged && questions.size < MISCONCEPTION_MIN_QUESTIONS) continue;
    if ((resolved.get(id) ?? "") > on) continue;
    const name = catalogue.misconceptionName(id);
    if (name) facts.push({ id, name, on: dayOf(on), at: on });
  }
  return facts.sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id)).map(({ id, name, on }) => ({ id, name, on }));
}

/**
 * Everything Mindspark remembers, derived on read. `events` is the evidence log, oldest first. Facts the student
 * removed are left out here, so no caller can show or send them; evidence from before "Forget everything" is
 * ignored.
 */
export function deriveMemory(profile: MemoryProfile, events: readonly EvidenceEvent[], today: string, catalogue: MemoryCatalogue): LearningMemory {
  const stored = profile.memory ?? EMPTY_STORED_MEMORY;
  const hidden = new Set(stored.hidden);
  const forgotAt = stored.since ?? "";
  const windowStart = addDays(today, -WINDOW_DAYS);
  const kept = events.filter((e) => e.at >= forgotAt && e.k !== "summary");
  const recent = kept.filter((e) => dayOf(e.at) >= windowStart);
  const answers = recent.filter((e): e is AnswerEvent => e.k === "answer");

  const onboarding = { id: "onboarding", text: onboardingGoalText(profile), setOn: "", fromOnboarding: true };
  const goals = [...(hidden.has(factKey.onboardingGoal()) ? [] : [onboarding]), ...stored.goals];

  const lastSession = deriveLastSession(kept, catalogue);

  return {
    goals,
    struggles: deriveStruggles(answers, profile.mastery, forgotAt, catalogue)
      .filter((s) => !hidden.has(factKey.struggle(s.subtopicId)))
      .slice(0, MAX_STRUGGLES),
    misconceptions: deriveMisconceptions(recent, catalogue, profile.misconceptions ?? {}, forgotAt)
      .filter((m) => !hidden.has(factKey.misconception(m.id)))
      .slice(0, MAX_MISCONCEPTIONS),
    whatHelped: deriveHelped(recent, catalogue).filter((h) => !hidden.has(factKey.helped(h.subtopicId, h.strategy))),
    stillToExplain: deriveStillToExplain(kept, catalogue).filter((s) => !hidden.has(factKey.explain(s.subtopicId))),
    preferences: stored.preferences,
    ...(lastSession && !hidden.has(factKey.lastSession(lastSession.subtopicId, lastSession.on)) ? { lastSession } : {}),
    hidden: stored.hidden,
  };
}

/** Whether anything at all is remembered: the memory page's empty state. */
export function isEmptyMemory(memory: LearningMemory): boolean {
  return memory.goals.length === 0 && !memory.preferences.explanationStyle && !memory.preferences.pace && !hasLearningFacts(memory);
}

/** Whether anything has been learned from the student's work yet (goals and preferences aside). */
export function hasLearningFacts(memory: LearningMemory): boolean {
  return !(
    memory.struggles.length === 0 &&
    memory.misconceptions.length === 0 &&
    memory.whatHelped.length === 0 &&
    memory.stillToExplain.length === 0 &&
    !memory.lastSession
  );
}
