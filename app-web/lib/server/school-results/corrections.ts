import "server-only";
import { z } from "zod";
import { withYear } from "@/lib/domain/school-results/cards";
import { correct, type Corrected, type Correction } from "@/lib/domain/school-results/correct";
import { isMark } from "@/lib/domain/school-results/entry";
import type { Mark, Marks, ReportCard, ResultSheet } from "@/lib/domain/school-results/types";
import { sameMark, tenthsOf } from "@/lib/domain/school-results/work-out";
import { allOrNothing, Refused, type Outcome } from "@/lib/server/schools/outcome";
import { getCountry } from "@/lib/content/countries";
import { listWords } from "@/lib/domain/schools/staff-rules";
import type { SheetPass } from "./access";
import { cardsIn, earlierTerms } from "./earlier";
import { termWords } from "./facts";
import { say } from "./marks";

/** Putting one student's published marks in one subject right. Looked at first, then done: the same working both times. */
const mark = z.union([z.number().min(0).max(100), z.literal("absent"), z.null()]);
export const correctionSchema = z.object({ studentId: z.string().max(60), subjectKey: z.string().max(60), was: z.record(z.string().max(60), mark), marks: z.record(z.string().max(60), mark) });
export type SentCorrection = z.infer<typeof correctionSchema>;

interface Figures {
  total: number | null;
  grade: string | null;
  average: number;
  position?: number;
}
export interface CorrectionPlan {
  said: string[];
  before: Figures;
  after: Figures;
  /** Other students whose place or class figures move. */
  others: number;
  /** The average so far, or the year's, on cards already published for later terms moves too: those terms' names. */
  year: string | null;
}

interface Plan extends CorrectionPlan {
  corrected: Corrected;
  later: Array<{ sheetId: string; card: ReportCard }>;
}

const figures = (card: ReportCard, key: string): Figures => {
  const s = card.subjects.find((x) => x.key === key);
  return { total: s?.total ?? null, grade: s?.grade ?? null, average: card.average, ...(card.position !== undefined ? { position: card.position } : {}) };
};

async function plan(pass: SheetPass, sheet: ResultSheet, sent: SentCorrection, at: string): Promise<Plan> {
  if (sheet.status !== "published") throw new Refused("These results aren't published yet, so the subject can simply be given back.");
  const { repo, school } = pass;
  const cards = new Map((await repo.cards(sheet.id)).flatMap((r) => (r.card ? [[r.studentId, r.card] as const] : [])));
  const own = cards.get(sent.studentId);
  const listed = school.subjects.find((s) => s.key === sent.subjectKey);
  const line = own?.subjects.find((s) => s.key === sent.subjectKey);
  if (!own || (!listed && !line)) throw new Refused("That student or subject can't be found.");
  const marks: Marks = {};
  for (const p of own.parts) {
    const value: Mark = sent.marks[p.key] ?? null;
    if (!isMark(value, p.max)) throw new Refused(`${p.name} is out of ${p.max}, with one decimal place at most.`);
    if (!sameMark(line?.marks[p.key], sent.was[p.key])) throw new Refused("Someone else corrected this just now. Reload the page to see the marks as they are.");
    marks[p.key] = value;
  }
  const subject = line ?? listed!;
  const change: Correction = { studentId: sent.studentId, subject: { key: subject.key, name: subject.name, ...(subject.subjectId ? { subjectId: subject.subjectId } : {}) }, marks };
  const earlier = own.yearAverage === undefined ? undefined : await earlierTerms(repo, sheet, [...cards.keys()]);
  const corrected = correct(cards, sheet.scheme, change, school.subjects.map((s) => s.key), at, earlier);
  if (typeof corrected === "string") throw new Refused(corrected);

  const terms = getCountry(school.country).terms;
  const later: Plan["later"] = [];
  const moved: string[] = [];
  for (let term = sheet.term + 1; term < terms.length; term += 1) {
    const found = (await cardsIn(repo, { year: sheet.year, term }, sheet.classId, [sent.studentId])).get(sent.studentId);
    const before = found && (await earlierTerms(repo, { year: sheet.year, term, classId: sheet.classId }, [sent.studentId]));
    if (found && before) {
      const tenths = tenthsOf(marks, own.parts);
      const takes = Object.values(marks).some((m) => m !== null);
      const theirs = { ...before[sheet.term]?.get(sent.studentId) };
      delete theirs[sent.subjectKey];
      const put = before.map((t, i) => (i === sheet.term ? new Map([[sent.studentId, takes ? { ...theirs, [sent.subjectKey]: tenths } : theirs]]) : t));
      const card = withYear(found.card, sent.studentId, put, { at, said: `${subject.name}, ${terms[sheet.term]}: the total was corrected, so the ${found.card.yearSoFar ? "average so far" : "year's average"} is worked out again` });
      if (!card) continue;
      later.push({ sheetId: found.sheetId, card });
      moved.push(terms[term]!);
    }
  }
  return {
    said: corrected.said,
    before: figures(own, sent.subjectKey),
    after: figures(corrected.cards.get(sent.studentId)!, sent.subjectKey),
    others: corrected.cards.size - 1,
    year: moved.length > 0 ? listWords(moved) : null,
    corrected,
    later,
  };
}

const shown = ({ said, before, after, others, year }: Plan): CorrectionPlan => ({ said, before, after, others, year });

/** What the correction would do. Changes nothing. */
export function lookAtCorrection(pass: SheetPass, sent: SentCorrection, now = new Date()): Promise<Outcome<{ plan: CorrectionPlan }>> {
  return allOrNothing(async () => ({ plan: shown(await plan(pass, (await pass.repo.sheetById(pass.sheet.id))!, sent, now.toISOString())) }));
}

/** `others`: how many other cards the administrator was told would change. */
export function correctResult(pass: SheetPass, sent: SentCorrection, others: number, now = new Date()): Promise<Outcome<{ said: string[] }>> {
  return allOrNothing(async () => {
    const { repo, school } = pass;
    const sheet = (await repo.sheetById(pass.sheet.id, { lock: true }))!;
    // Later terms' sheets are held as well, published or not: publishing one reads this term's cards.
    for (let term = sheet.term + 1; term < getCountry(school.country).terms.length; term += 1) for (const s of await repo.sheets({ year: sheet.year, term })) if (s.classId === sheet.classId) await repo.sheetById(s.id, { lock: true });
    const done = await plan(pass, sheet, sent, now.toISOString());
    if (done.others !== others) throw new Refused("Something else changed since you looked. Look at what this changes again.");
    await repo.putCards(sheet.id, [...done.corrected.cards].map(([studentId, card]) => ({ studentId, card })));
    await repo.putScores(sheet.id, sent.subjectKey, [{ studentId: sent.studentId, marks: sent.marks }]);
    for (const { sheetId, card } of done.later) await repo.putCards(sheetId, [{ studentId: sent.studentId, card }]);
    const student = await repo.studentById(sent.studentId);
    for (const said of done.said) await say(pass, "result-corrected", `Corrected ${student?.name ?? "a student"}'s results, ${termWords(school, sheet)}. ${said}`, student?.profileId ?? undefined);
    return { said: done.said };
  });
}
