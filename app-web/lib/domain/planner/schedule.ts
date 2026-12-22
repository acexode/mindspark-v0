import type { MasteryMap } from "@/lib/domain/mastery/mastery";
import { apportion } from "@/lib/domain/utme/random";
import { addDays, DAY_LABELS, daysBetween, mondayOf } from "./dates";
import { averageMastery, shareReason, slotHref, subjectQueue, subjectWeight, type QueueItem } from "./priorities";
import { examDateFor } from "./settings";
import { SLOT_MINUTES, type KeptSession, type PlanDay, type PlanMark, type PlannerSettings, type PlannerSubject, type PlanSlot, type WeekPlan } from "./types";

export interface PlanInput {
  today: string;
  settings: PlannerSettings;
  subjects: PlannerSubject[];
  mastery: MasteryMap;
  marks: Record<string, PlanMark[]>;
  /** Today's sessions as the student first saw them; they stay put however much is learned today. */
  kept?: readonly KeptSession[];
  /** Any date in the week to plan; defaults to `today`. A later week is planned in full from current mastery. */
  weekOf?: string;
}

interface Active {
  subject: PlannerSubject;
  exam: string | null;
  daysToExam: number | null;
  average: number;
  weight: number;
  quota: number;
  remaining: number;
  queue: QueueItem[];
  assigned: number;
}

export const slotKey = (date: string, subtopicId: string, kind: string) => `${date}|${subtopicId}|${kind}`;

/**
 * The Monday-to-Sunday week containing `today`. Derived on every read from current mastery,
 * so the plan re-shapes itself as the student learns; only marked slots and today's kept sessions stay as they were.
 * Past days show what was marked; later days are planned afresh.
 */
export function buildWeekPlan(input: PlanInput): WeekPlan {
  const { today, settings, mastery } = input;
  const monday = mondayOf(input.weekOf && input.weekOf > today ? input.weekOf : today);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const slotsOn = (i: number) => Math.floor(Math.max(0, settings.dayMinutes[i] ?? 0) / SLOT_MINUTES);
  const marksOn = (date: string) => input.marks[date] ?? [];

  const active: Active[] = input.subjects
    .map((subject) => {
      const exam = examDateFor(settings, subject.id);
      const daysToExam = exam ? daysBetween(today, exam) : null;
      const average = averageMastery(subject, mastery);
      return { subject, exam, daysToExam, average, weight: subjectWeight(average, daysToExam) * (subject.gradePriority?.factor ?? 1), quota: 0, remaining: 0, queue: [], assigned: 0 };
    })
    .filter((a) => a.subject.candidates.length > 0 && (a.daysToExam === null || a.daysToExam > 0));

  const eligibleOn = (date: string) => active.filter((a) => a.exam === null || date < a.exam);
  const upcoming = dates.map((date, i) => ({ date, i })).filter(({ date }) => date >= today);
  const totalSlots = upcoming.reduce((n, { date, i }) => n + (eligibleOn(date).length > 0 ? slotsOn(i) : 0), 0);

  const quotas = withFloor(apportion(Object.fromEntries(active.map((a) => [a.subject.id, a.weight])), totalSlots), active, totalSlots);
  const keptToday = dates.includes(today) ? (input.kept ?? []) : [];
  const usedToday = new Set([...marksOn(today), ...keptToday].map((s) => s.subtopicId));
  for (const a of active) {
    a.quota = quotas[a.subject.id] ?? 0;
    a.remaining = a.quota;
    a.queue = subjectQueue({ subject: a.subject, mastery, today, daysToExam: a.daysToExam, count: totalSlots, exclude: usedToday });
  }

  const days: PlanDay[] = dates.map((date, i) => {
    const base = { date, label: DAY_LABELS[i], isToday: date === today, past: date < today };
    const planned = slotsOn(i);
    const marked = marksOn(date).map((m) => fromMark(m, date, input.subjects));
    if (date < today) {
      if (settings.startedOn && date < settings.startedOn) return { ...base, minutes: 0, slots: marked, unmarked: 0, note: "Before your plan" };
      return { ...base, minutes: planned * SLOT_MINUTES, slots: marked, unmarked: Math.max(0, planned - marked.length), note: planned === 0 ? "Rest day" : null };
    }
    const eligible = eligibleOn(date);
    if (planned === 0 || eligible.length === 0) {
      const note = planned === 0 ? "Rest day" : active.length > 0 || input.subjects.length > 0 ? "After your exams" : "Nothing to plan";
      return { ...base, minutes: 0, slots: marked, unmarked: 0, note };
    }
    const slots = date === today ? withKept(keptToday, marked, eligible, mastery, date) : [...marked];
    for (const s of slots) {
      const a = active.find((x) => x.subject.id === s.subjectId);
      if (!a) continue;
      a.remaining -= 1;
      if (s.status === null) a.assigned += 1;
    }
    let previous: string | null = slots.at(-1)?.subjectId ?? null;
    while (slots.length < planned) {
      const a = pickSubject(eligible, previous, slots);
      if (!a) break;
      // Never the same subtopic twice in one day; a repeat waits for another day.
      const at = a.queue.findIndex((q) => !slots.some((s) => s.subtopicId === (q.candidate?.subtopicId ?? a.subject.id)));
      const item = a.queue.splice(at, 1)[0];
      a.remaining -= 1;
      a.assigned += 1;
      previous = a.subject.id;
      slots.push(toSlot(item, a.subject, date));
    }
    return { ...base, minutes: planned * SLOT_MINUTES, slots, unmarked: 0, note: null };
  });

  const weekMarks = dates.flatMap(marksOn);
  const attempted = (a: Active) => a.subject.candidates.some((c) => (mastery[c.subtopicId]?.evidenceCount ?? 0) > 0);
  const weakest = active.filter(attempted).sort((x, y) => x.average - y.average)[0];
  const sharedExam = active.length > 1 && active.every((a) => a.exam === active[0].exam);
  const shares = active
    .map((a) => {
      const slots = a.assigned + (dates.includes(today) ? marksOn(today).filter((m) => m.subjectId === a.subject.id).length : 0);
      return {
        subjectId: a.subject.id,
        name: a.subject.name,
        accent: a.subject.accent,
        slots,
        averageMastery: a.average,
        daysToExam: a.daysToExam,
        reason: shareReason({ slots, average: a.average, attempted: attempted(a), weakest: active.length > 1 && a === weakest, daysToExam: a.daysToExam, sharedExam, priorityNote: a.subject.gradePriority?.note }),
      };
    })
    .filter((s) => s.slots > 0)
    .sort((x, y) => y.slots - x.slots);

  const ahead = active.filter((a) => a.exam !== null).sort((x, y) => x.exam!.localeCompare(y.exam!));
  const nextExam = ahead[0]
    ? {
        date: ahead[0].exam!,
        days: ahead[0].daysToExam!,
        subjectNames: ahead.filter((a) => a.exam === ahead[0].exam).map((a) => a.subject.name),
      }
    : null;

  const planned = days.reduce((n, d) => n + d.slots.length + d.unmarked, 0);
  return {
    days,
    shares,
    nextExam,
    totals: {
      planned,
      done: weekMarks.filter((m) => m.status === "done").length,
      skipped: weekMarks.filter((m) => m.status === "skipped").length,
      minutes: planned * SLOT_MINUTES,
    },
  };
}

/** Today's kept sessions in their first order, marked ones as marked, then any mark that was not among them. */
function withKept(kept: readonly KeptSession[], marked: PlanSlot[], eligible: Active[], mastery: MasteryMap, date: string): PlanSlot[] {
  const slots = kept.flatMap((k) => {
    const mark = marked.find((m) => m.key === slotKey(date, k.subtopicId, k.kind));
    if (mark) return [mark];
    const subject = eligible.find((a) => a.subject.id === k.subjectId)?.subject;
    const candidate = subject?.candidates.find((c) => c.subtopicId === k.subtopicId) ?? null;
    // The subject was dropped, its exam has passed, or the subtopic is no longer open to this student.
    if (!subject || (!candidate && k.kind !== "quiz")) return [];
    const workedOn = candidate !== null && (mastery[k.subtopicId]?.evidenceCount ?? 0) > k.answersThen;
    return [toSlot({ kind: k.kind, candidate, reason: workedOn ? "You have worked on this today. Mark it done when you are happy with it." : k.reason }, subject, date)];
  });
  return [...slots, ...marked.filter((m) => !slots.includes(m))];
}

/** What to keep of today's sessions, or null when `kept` already holds exactly these. */
export function keptSessions(plan: WeekPlan, mastery: MasteryMap, kept: readonly KeptSession[]): KeptSession[] | null {
  const slots = plan.days.find((d) => d.isToday)?.slots ?? [];
  const find = (s: PlanSlot) => kept.find((k) => k.subtopicId === s.subtopicId && k.kind === s.kind);
  if (slots.length === kept.length && slots.every(find)) return null;
  return slots.map((s) => find(s) ?? { subjectId: s.subjectId, subtopicId: s.subtopicId, kind: s.kind, reason: s.reason, answersThen: mastery[s.subtopicId]?.evidenceCount ?? 0 });
}

/** Every subject gets at least one session when there is room, taken from the largest share. */
function withFloor(quotas: Record<string, number>, active: Active[], total: number): Record<string, number> {
  const out = { ...quotas };
  if (total < active.length) return out;
  for (const a of active) {
    if ((out[a.subject.id] ?? 0) > 0) continue;
    const donor = Object.keys(out).sort((x, y) => out[y] - out[x])[0];
    if (!donor || out[donor] <= 1) continue;
    out[donor] -= 1;
    out[a.subject.id] = 1;
  }
  return out;
}

/** The subject furthest behind its share, avoiding the same subject twice in a row when there is a choice. */
function pickSubject(eligible: Active[], previous: string | null, today: PlanSlot[]): Active | null {
  const ready = eligible.filter((a) => a.queue.some((q) => !today.some((s) => s.subtopicId === (q.candidate?.subtopicId ?? a.subject.id))));
  if (ready.length === 0) return null;
  // Share left dominates; a repeat or a second session of the same subject that day only breaks near-ties.
  const score = (a: Active) =>
    (a.remaining > 0 ? 1 : -1) +
    (a.quota > 0 ? a.remaining / a.quota : 0) -
    (a.subject.id === previous ? 0.5 : 0) -
    today.filter((s) => s.subjectId === a.subject.id).length * 0.25 +
    a.weight * 0.001;
  return [...ready].sort((x, y) => score(y) - score(x))[0];
}

function toSlot(item: QueueItem, subject: PlannerSubject, date: string): PlanSlot {
  const c = item.candidate;
  const subtopicId = c?.subtopicId ?? subject.id;
  return {
    key: slotKey(date, subtopicId, item.kind),
    date,
    kind: item.kind,
    subjectId: subject.id,
    subjectName: subject.name,
    accent: subject.accent,
    subtopicId,
    title: c ? c.subtopicName : `${subject.name} timed quiz`,
    context: c ? c.topicName : "Whole subject",
    href: slotHref(item.kind, c, subject.slug),
    minutes: SLOT_MINUTES,
    reason: item.reason,
    status: null,
  };
}

function fromMark(mark: PlanMark, date: string, subjects: PlannerSubject[]): PlanSlot {
  const subject = subjects.find((s) => s.id === mark.subjectId);
  const candidate = subject?.candidates.find((c) => c.subtopicId === mark.subtopicId) ?? null;
  return {
    key: mark.key,
    date,
    kind: mark.kind,
    subjectId: mark.subjectId,
    subjectName: subject?.name ?? "",
    accent: subject?.accent ?? "var(--brand)",
    subtopicId: mark.subtopicId,
    title: mark.title,
    context: candidate?.topicName ?? (mark.kind === "quiz" ? "Whole subject" : ""),
    href: !subject ? "/home" : candidate || mark.kind === "quiz" ? slotHref(mark.kind, candidate, subject.slug) : `/library/${subject.slug}`,
    minutes: SLOT_MINUTES,
    reason: mark.status === "done" ? "Marked done." : "Skipped. It comes back in a later week if it still needs work.",
    status: mark.status,
  };
}
