import "server-only";
import { getLesson, getSubject, getSubtopic } from "@/lib/content/loader";
import { fitToClass } from "@/lib/content/misconception-class";
import type { Misconception } from "@/lib/content/misconception-schema";
import { learnHref } from "@/lib/content/navigation";
import { toPublicQuestion, type ContentBlock, type PublicQuestion, type Question } from "@/lib/content/schema";
import { chooseProbes, MIN_PROBES, PROBE_COUNT, triggerQuestions } from "@/lib/domain/misconceptions/check";
import { patternAgenda, type AgendaItem } from "@/lib/domain/misconceptions/followup";
import { pickRemedyBlocks } from "@/lib/domain/misconceptions/remedy";
import { readMisconceptionMap } from "@/lib/domain/misconceptions/summary";
import type { MisconceptionMap, MisconceptionState } from "@/lib/domain/misconceptions/types";
import { localDate } from "@/lib/domain/student/activity";
import type { StudentProfile } from "@/lib/domain/student/types";
import { getMisconception, probePool, remedyExample, subtopicQuestions } from "./catalogue";

/** Fix-it pathway: this many targeted questions. */
export const FIX_IT_QUESTIONS = 3;

export const patternsOf = (profile: Pick<StudentProfile, "misconceptions">): MisconceptionMap => readMisconceptionMap(profile.misconceptions);

const answeredSet = (profile: StudentProfile) => new Set(Object.values(profile.answeredQuestionIds).flat());

/** A catalogue entry fitted to the student's class: use this, not `getMisconception`, wherever questions or lessons are chosen. */
export function misconceptionFor(profile: Pick<StudentProfile, "classLevel">, id: string): Misconception | null {
  const misconception = getMisconception(id);
  return misconception && fitToClass(misconception, profile.classLevel, (subtopicIds) => probePool({ ...misconception, subtopicIds }).length);
}

/** The student-facing parts of a misconception. The teacher description and answer keys stay on the server. */
export interface PatternSummary {
  id: string;
  name: string;
  wording: string;
  subjectName: string;
  subtopicNames: string[];
}

export function patternSummary(misconception: Misconception): PatternSummary {
  const subjectId = misconception.id.split(".mc.")[0]!;
  return {
    id: misconception.id,
    name: misconception.name,
    wording: misconception.studentWording,
    subjectName: getSubject(subjectId)?.name ?? "",
    subtopicNames: misconception.subtopicIds.flatMap((s) => getSubtopic(s)?.subtopic.name ?? []),
  };
}

/** The questions for a new check: the catalogue's probes first, unanswered first, never the triggers. */
export function probesFor(profile: StudentProfile, misconception: Misconception, state: MisconceptionState): string[] {
  return chooseProbes({
    subtopicIds: misconception.subtopicIds,
    preferred: misconception.remedy.probeQuestionIds,
    pool: probePool(misconception).map((q) => ({ id: q.id, subtopicId: q.subtopicId })),
    answered: answeredSet(profile),
    exclude: triggerQuestions(state),
  });
}

/** Whether a suspicion can be checked: enough mapped questions besides the ones that raised it. */
export function canCheck(profile: StudentProfile, misconception: Misconception, state: MisconceptionState): boolean {
  return state.status === "checking" || probesFor(profile, misconception, state).length >= MIN_PROBES;
}

/** Questions already used on this pattern: kept out of the fix-it set and the follow-ups while others remain. */
const usedOn = (state: MisconceptionState) => new Set([...triggerQuestions(state), ...(state.check?.questionIds ?? [])]);

/** One question for a follow-up: a mapped question not used yet if there is one, otherwise any from the pool. */
export function followUpQuestion(profile: StudentProfile, misconception: Misconception, state: MisconceptionState): Question | null {
  const pool = probePool(misconception);
  const input = {
    subtopicIds: misconception.subtopicIds,
    preferred: misconception.remedy.probeQuestionIds,
    pool: pool.map((q) => ({ id: q.id, subtopicId: q.subtopicId })),
    answered: answeredSet(profile),
  };
  const id = chooseProbes({ ...input, exclude: usedOn(state) }, 1)[0] ?? chooseProbes({ ...input, exclude: new Set() }, 1)[0];
  return pool.find((q) => q.id === id) ?? null;
}

/** Three targeted questions: mapped ones not used yet first, then others from the same subtopics. */
export function fixItQuestions(profile: StudentProfile, misconception: Misconception, state: MisconceptionState): PublicQuestion[] {
  const used = usedOn(state);
  const answered = answeredSet(profile);
  const fresh = (list: Question[]) => list.filter((q) => !used.has(q.id)).sort((a, b) => Number(answered.has(a.id)) - Number(answered.has(b.id)));
  const picked = new Map<string, Question>();
  for (const q of [...fresh(probePool(misconception)), ...fresh(subtopicQuestions(misconception)), ...probePool(misconception)]) {
    if (picked.size === FIX_IT_QUESTIONS) break;
    picked.set(q.id, q);
  }
  return [...picked.values()].map(toPublicQuestion);
}

export interface RemedyLesson {
  title: string;
  href: string;
  blocks: ContentBlock[];
}

/** The remedy lessons, each with the few blocks that speak to this mistake (chosen by code, `pickRemedyBlocks`). */
export function remedyLessons(misconception: Misconception): RemedyLesson[] {
  const text = `${misconception.name} ${misconception.description} ${misconception.studentWording}`;
  return misconception.remedy.lessonIds.slice(0, 2).flatMap((lessonId) => {
    const subtopicId = lessonId.replace(/\.lesson$/, "");
    const lesson = getLesson(subtopicId);
    const found = getSubtopic(subtopicId);
    if (!lesson || !found) return [];
    const blocks = pickRemedyBlocks(lesson.blocks, text).map((i) => lesson.blocks[i]!);
    return [{ title: found.subtopic.name, href: learnHref(found.subject, found.topic, found.subtopic), blocks }];
  });
}

/** The worked example to walk through, with its page, when the subtopic has one. */
export function remedyWalkthrough(misconception: Misconception): { title: string; href: string; problem: string } | null {
  const example = remedyExample(misconception);
  if (!example) return null;
  const subtopicId = example.id.replace(/\.we\d{2}$/, "");
  const found = getSubtopic(subtopicId);
  if (!found) return null;
  return { title: example.title, href: `${learnHref(found.subject, found.topic, found.subtopic)}/examples/${example.id.slice(-4)}`, problem: example.problem };
}

/** Today's pattern work, with the names to show; ids the catalogue no longer has are skipped. */
export function agendaFor(profile: StudentProfile, today = localDate()): Array<AgendaItem & { pattern: PatternSummary }> {
  const map = patternsOf(profile);
  return patternAgenda(map, today).flatMap((item) => {
    const misconception = misconceptionFor(profile, item.id);
    // A suspicion the bank cannot check yet waits quietly rather than offering a check that would fail.
    if (!misconception || (item.kind === "check" && !canCheck(profile, misconception, map[item.id]!))) return [];
    return [{ ...item, pattern: patternSummary(misconception) }];
  });
}

export { PROBE_COUNT };
