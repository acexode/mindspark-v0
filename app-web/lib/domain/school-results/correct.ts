import { markText } from "./entry";
import type { Marks, ReportCard, ResultScheme } from "./types";
import { sameMark, takesSubject, workOut, type EarlierTerm, type SubjectName } from "./work-out";

/**
 * Putting a published mark right. Everything is worked out again from the marks on the cards themselves, so names, comments
 * and the way of marking stay as they were published. The student whose mark it is gets the old and the new mark written on
 * their card. The others change only where they are compared with the class: places, averages, highest and lowest.
 */
export interface Correction {
  studentId: string;
  /** The subject as the school lists it now, for one that is being added. */
  subject: SubjectName;
  /** Every part. All null takes the subject off the card. */
  marks: Marks;
}
export interface Corrected {
  /** Only the cards that change. */
  cards: Map<string, ReportCard>;
  /** "Physics, 2nd test: 12 changed to 21". */
  said: string[];
}

const word = (mark: Marks[string] | undefined) => markText(mark) || "no mark";

export function saidOf(before: Marks | undefined, { subject, marks }: Correction, parts: ReportCard["parts"]): string[] {
  const list = (m: Marks) => parts.map((p) => `${p.name} ${word(m[p.key])}`).join(", ");
  if (!takesSubject(before, parts)) return takesSubject(marks, parts) ? [`${subject.name} added: ${list(marks)}`] : [];
  if (!takesSubject(marks, parts)) return [`${subject.name} taken off. It was ${list(before!)}`];
  return parts.filter((p) => !sameMark(before![p.key], marks[p.key])).map((p) => `${subject.name}, ${p.name}: ${word(before![p.key])} changed to ${word(marks[p.key])}`);
}

/** `order`: subject keys as the school lists them, for where an added subject goes. */
export function correct(cards: ReadonlyMap<string, ReportCard>, scheme: Pick<ResultScheme, "positions" | "comparisons" | "overall">, change: Correction, order: readonly string[], at: string, earlier?: readonly EarlierTerm[]): Corrected | string {
  const own = cards.get(change.studentId);
  if (!own) return "This student has no report card for this term.";
  const { parts, bands } = own;
  const said = saidOf(own.subjects.find((s) => s.key === change.subject.key)?.marks, change, parts);
  if (said.length === 0) return "Nothing has been changed yet.";
  if (takesSubject(change.marks, parts) && parts.some((p) => (change.marks[p.key] ?? null) === null)) return "Give every part a mark, or Abs. Clear them all if they don't take the subject.";

  const names = new Map<string, SubjectName>([[change.subject.key, change.subject]]);
  for (const card of cards.values()) for (const { key, name, subjectId } of card.subjects) names.set(key, { key, name, ...(subjectId ? { subjectId } : {}) });
  const rank = (key: string) => (order.includes(key) ? order.indexOf(key) : order.length);
  const subjects = [...names.values()].sort((a, b) => rank(a.key) - rank(b.key));
  const students = [...cards].map(([id, card]) => {
    const marks: Record<string, Marks> = Object.fromEntries(card.subjects.map((s) => [s.key, s.marks]));
    if (id === change.studentId) marks[change.subject.key] = change.marks;
    return { id, marks };
  });
  const again = workOut({ scheme: { parts, bands, ...scheme }, subjects, students, earlier });
  if (!again.has(change.studentId)) return "That would leave the card with no subjects at all.";

  // A card published before class highs and lows were kept doesn't start showing them because of a correction.
  if (own.classHighest === undefined) {
    for (const result of again.values()) {
      delete result.classHighest;
      delete result.classLowest;
    }
  }

  const changed = new Map<string, ReportCard>();
  for (const [id, card] of cards) {
    const result = again.get(id)!;
    const next: ReportCard =
      id === change.studentId
        ? { ...card, ...result, corrections: [...card.corrections, ...said.map((s) => ({ at, said: s }))] }
        : {
            ...card,
            ...pick(result),
            subjects: card.subjects.map((s) => ({ ...s, ...pick(result.subjects.find((r) => r.key === s.key)!) })),
          };
    if (JSON.stringify(next) !== JSON.stringify(card)) changed.set(id, next);
  }
  return { cards: changed, said };
}

/** What someone else's correction may move. Never their own totals, grades or year. */
const COMPARED = ["position", "classAverage", "classHighest", "classLowest", "highest", "lowest"] as const;
type Compared = Partial<Record<(typeof COMPARED)[number], number>>;
const pick = (r: Compared): Compared => Object.fromEntries(COMPARED.flatMap((k) => (r[k] === undefined ? [] : [[k, r[k]]])));
