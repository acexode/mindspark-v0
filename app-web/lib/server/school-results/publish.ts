import "server-only";
import { plural } from "@/lib/domain/classes/labels";
import { cardFor } from "@/lib/domain/school-results/cards";
import { leftOff, stillOut } from "@/lib/domain/school-results/progress";
import type { ReportCard, ResultSheet } from "@/lib/domain/school-results/types";
import { listWords } from "@/lib/domain/schools/staff-rules";
import { attendanceFor } from "@/lib/server/school-days/totals";
import { allOrNothing, Refused, type Outcome } from "@/lib/server/schools/outcome";
import type { SheetPass } from "./access";
import { earlierTerms, isLastTerm, showsEarlier } from "./earlier";
import { sheetFacts, signs, standing, termName, termWords, type SheetFacts } from "./facts";
import { say } from "./marks";

/** Approving a class's results, opening them again, and publishing: each one transaction with the sheet's row held. */
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_MS = 366 * 24 * 60 * 60 * 1000;

const held = async (pass: SheetPass): Promise<ResultSheet> => (await pass.repo.sheetById(pass.sheet.id, { lock: true }))!;

/** What is wrong with the next term's first day, or null. It may be left out: a school doesn't always know yet. */
export function nextTermProblem(day: string | null, after: string | null): string | null {
  if (day === null) return null;
  const at = DAY.test(day) ? Date.parse(`${day}T00:00:00Z`) : NaN;
  if (Number.isNaN(at)) return "Choose a date, or leave it empty.";
  if (after && day <= after) return "The next term starts after this one ends.";
  if (after && at - Date.parse(`${after}T00:00:00Z`) > YEAR_MS) return "That's more than a year away. Check the date.";
  return null;
}

/** The dates of the sheet's own term, while the school's calendar is still on it. */
export function termDates({ school }: Pick<SheetPass, "school">, sheet: Pick<ResultSheet, "year" | "term">): { from: string; to: string } | null {
  const c = school.calendar;
  return c && c.year === sheet.year && c.term === sheet.term ? { from: c.startsOn, to: c.endsOn } : null;
}

/** Why a class can't be approved yet, as one sentence, or null. */
export function notReadyBecause(facts: SheetFacts): string | null {
  if (facts.progress.every((p) => p.taking === 0)) return "No marks have been entered yet.";
  const out = stillOut(facts.progress);
  if (out.length === 0) return null;
  return `${listWords(out.map((s) => s.name))} ${out.length === 1 ? "has" : "have"} marks but ${out.length === 1 ? "hasn't" : "haven't"} been handed in.`;
}

/** `leaveOff`: the subjects without a single mark, as the administrator was shown them. They won't be on any card. */
export function approve(pass: SheetPass, input: { nextTermStarts: string | null; leaveOff: string[] }, now = new Date()): Promise<Outcome> {
  return allOrNothing(async () => {
    const sheet = await held(pass);
    if (sheet.status !== "open") throw new Refused(sheet.status === "approved" ? "These results are already approved." : "These results are already published.");
    const facts = await sheetFacts(pass.repo, pass.school, sheet);
    const why = notReadyBecause(facts);
    if (why) throw new Refused(why);
    const unseen = leftOff(facts.progress).filter((s) => !input.leaveOff.includes(s.key));
    if (unseen.length > 0) throw new Refused(`${listWords(unseen.map((s) => s.name))} ${unseen.length === 1 ? "has" : "have"} no marks. Reload the page and look again before you approve.`);
    const wrong = nextTermProblem(input.nextTermStarts, termDates(pass, sheet)?.to ?? null);
    if (wrong) throw new Refused(wrong);
    await pass.repo.changeSheet(sheet.id, { status: "approved", approvedAt: now.toISOString(), approvedBy: pass.staff.id, nextTermStarts: input.nextTermStarts });
    await say(pass, "results-approved", `Approved the results of ${pass.className}, ${termWords(pass.school, sheet)}`);
    return {};
  });
}

/** Back to open, with every subject still handed in: give back the one that needs changing. */
export function openAgain(pass: SheetPass): Promise<Outcome> {
  return allOrNothing(async () => {
    const sheet = await held(pass);
    if (sheet.status === "published") throw new Refused("These results are already published. You can correct a mark instead.");
    if (sheet.status === "open") throw new Refused("These results are open already.");
    await pass.repo.changeSheet(sheet.id, { status: "open", approvedAt: null, approvedBy: null });
    await say(pass, "results-given-back", `Opened the results of ${pass.className} again after they were approved`);
    return {};
  });
}

/** Every student's card as it would be published at this moment. */
export async function makeCards(pass: SheetPass, sheet: ResultSheet, facts: SheetFacts, now: Date): Promise<Array<{ studentId: string; card: ReportCard }>> {
  const { school, repo } = pass;
  const ids = facts.students.map((s) => s.id);
  const results = standing(facts, showsEarlier(school, sheet) ? await earlierTerms(repo, sheet, ids) : undefined);
  const dates = termDates(pass, sheet);
  const attendance = dates ? await attendanceFor(repo, { studentIds: ids, ...dates }) : null;
  const about = {
    sheet,
    school: { name: school.name, town: school.town, region: school.region, ...school.letterhead },
    className: pass.className,
    level: pass.klass.level,
    termName: termName(school, sheet.term),
    last: isLastTerm(school, sheet.term),
    termEnded: dates?.to ?? null,
    teacher: signs(pass.klass, facts.staff),
    head: facts.staff.find((s) => s.id === sheet.approvedBy)?.name ?? pass.staff.name,
    now: now.toISOString(),
  };
  return facts.students.flatMap((s) => {
    const result = results.get(s.id);
    return result ? [{ studentId: s.id, card: cardFor(about, s, result, facts.rows.get(s.id)?.notes ?? {}, attendance?.get(s.id) ?? null) }] : [];
  });
}

/** Works every card out once and keeps it. A second press finds the results published and changes nothing. */
export function publish(pass: SheetPass, now = new Date()): Promise<Outcome<{ cards: number }>> {
  return allOrNothing(async () => {
    const sheet = await held(pass);
    if (sheet.status === "published") throw new Refused("These results are already published.");
    if (sheet.status !== "approved") throw new Refused("Approve these results first.");
    const facts = await sheetFacts(pass.repo, pass.school, sheet);
    const cards = await makeCards(pass, sheet, facts, now);
    if (cards.length === 0) throw new Refused("Nobody on this class's list has a mark, so there is nothing to publish.");
    await pass.repo.putCards(sheet.id, cards);
    await pass.repo.changeSheet(sheet.id, { status: "published", publishedAt: now.toISOString() });
    await say(pass, "results-published", `Published the results of ${pass.className}, ${termWords(pass.school, sheet)}: ${plural(cards.length, "report card")}`);
    return { cards: cards.length };
  });
}
