import { plural } from "./words";

/** How a subject is going, in words a parent can use, before any number. */
export interface LessonStanding {
  name: string;
  /** 0 to 100. */
  score: number;
  /** Answers it rests on. */
  answers: number;
}
export interface SubjectWords {
  id: string;
  name: string;
  /** "Going well". */
  word: string;
  tone: "good" | "growing" | "help" | "early";
  /** "6 of 38 lessons practised." */
  covered: string;
  strongest: string | null;
  needsPractice: string | null;
}

/** Fewer answers than this in a subject is too little to say how it is going. */
export const EARLY_ANSWERS = 5;
/** A lesson counts as weak or strong only after a few answers. */
export const SURE_ANSWERS = 3;
export const STRONG = 65;
export const WEAK = 40;

const lowest = (lessons: LessonStanding[]) => [...lessons].sort((a, b) => a.score - b.score || a.name.localeCompare(b.name))[0] ?? null;

/** The lesson that most needs practice, or null when none does. */
export const weakest = (lessons: readonly LessonStanding[]): string | null => lowest(lessons.filter((l) => l.answers >= SURE_ANSWERS && l.score < WEAK))?.name ?? null;

/** `lessons` are the ones practised; `total` is every lesson the subject has for this student. Null when none has been practised. */
export function subjectWords(subject: { id: string; name: string; total: number; lessons: readonly LessonStanding[] }): SubjectWords | null {
  const { lessons } = subject;
  if (lessons.length === 0) return null;
  const answers = lessons.reduce((n, l) => n + l.answers, 0);
  // How well they know what they have practised. The lessons not reached yet are the other half of the line, not a low mark.
  const score = lessons.reduce((n, l) => n + l.score, 0) / lessons.length;
  const [word, tone]: [string, SubjectWords["tone"]] =
    answers < EARLY_ANSWERS ? ["Just started", "early"] : score >= 85 ? ["Very strong", "good"] : score >= STRONG ? ["Going well", "good"] : score >= WEAK ? ["Coming along", "growing"] : ["Needs more practice", "help"];
  const best = [...lessons].filter((l) => l.answers >= SURE_ANSWERS && l.score >= STRONG).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))[0];
  return {
    id: subject.id,
    name: subject.name,
    word,
    tone,
    covered: `${lessons.length} of ${plural(subject.total, "lesson")} practised`,
    strongest: best?.name ?? null,
    needsPractice: weakest(lessons),
  };
}
