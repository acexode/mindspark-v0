import type { ClassTest, TestAttempt } from "./types";

/** When a test runs, and what that lets anyone do. The server's clock decides; nothing here trusts a browser's. */
export const MIN_MINUTES = 5;
export const MAX_MINUTES = 180;
export const MAX_DAYS_AHEAD = 60;
/** A slow connection's last save is taken up to this long after time is up. */
export const GRACE_MS = 30_000;

const MINUTE = 60_000;

/**
 * `closing` is from closing time until the answers may be shown: the half minute when late saves may still land, or
 * longer while a student with extra time is working. Until it is over a student who has finished could read the answers
 * out to one who has not.
 */
export type TestState = "draft" | "scheduled" | "open" | "closing" | "closed";

type Closing = Pick<ClassTest, "closesAt" | "extra">;
type Timed = Closing & Pick<ClassTest, "status" | "opensAt">;

export function testState(test: Timed, now: number): TestState {
  if (test.status === "draft") return "draft";
  if (now < Date.parse(test.opensAt)) return "scheduled";
  if (now < Date.parse(test.closesAt)) return "open";
  return now < resultsAt(test) ? "closing" : "closed";
}

export function resultsAt(test: Closing): number {
  const held = test.extra?.resultsHeldUntil;
  return Math.max(Date.parse(test.closesAt), held ? Date.parse(held) : 0) + GRACE_MS;
}

/** When the test closes for one student: later than for the class if they were given time of their own. */
export function closesFor(test: Closing, profileId: string): number {
  const own = test.extra?.people[profileId]?.until;
  return Math.max(Date.parse(test.closesAt), own ? Date.parse(own) : 0);
}

/** The test as one student has it. Once they have handed in, their own later closing time no longer matters. */
export function forStudent<T extends Closing>(test: T, profileId: string, handedIn: boolean): T {
  return handedIn ? test : { ...test, closesAt: new Date(closesFor(test, profileId)).toISOString() };
}

/** A student's own time: the full length, or up to closing time if that comes first. */
export function deadlineFor(test: Pick<ClassTest, "minutes" | "closesAt">, now: number): string {
  return new Date(Math.min(now + test.minutes * MINUTE, Date.parse(test.closesAt))).toISOString();
}

/** When a running attempt ends. A teacher may close a test early or add time, so its closing time is asked again each time. */
export function attemptEnd(attempt: Pick<TestAttempt, "deadline" | "profileId">, test: Closing): number {
  return Math.min(Date.parse(attempt.deadline), closesFor(test, attempt.profileId));
}

export function acceptsAnswers(attempt: Pick<TestAttempt, "deadline" | "submittedAt" | "profileId">, test: Closing, now: number): boolean {
  return !attempt.submittedAt && now <= attemptEnd(attempt, test) + GRACE_MS;
}

/** Why a test cannot run at these times, in words for the teacher, or null. */
export function scheduleProblem({ minutes, opensAt, closesAt }: { minutes: number; opensAt: number; closesAt: number }, now: number): string | null {
  if (!Number.isInteger(minutes) || minutes < MIN_MINUTES || minutes > MAX_MINUTES) return `Choose a time limit from ${MIN_MINUTES} to ${MAX_MINUTES} minutes.`;
  if (!Number.isFinite(opensAt) || !Number.isFinite(closesAt)) return "Choose when the test opens and closes.";
  if (closesAt <= Math.max(now, opensAt)) return "The closing time has to be after the test opens.";
  if (closesAt - Math.max(now, opensAt) < minutes * MINUTE) return `The test closes before a student could use all ${minutes} minutes. Close it later, or shorten it.`;
  if (closesAt - now > MAX_DAYS_AHEAD * 24 * 60 * MINUTE) return `Choose a closing time in the next ${MAX_DAYS_AHEAD} days.`;
  return null;
}

/* ------------------------------------------------ Nigerian time (UTC+1, no summer time) */

const LAGOS_MS = 60 * MINUTE;

/** An instant as a `datetime-local` field holds it, on a Nigerian clock whatever the device says. */
export function toLagosField(at: number): string {
  return new Date(at + LAGOS_MS).toISOString().slice(0, 16);
}

export function fromLagosField(value: string): number {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? Date.parse(`${value}:00.000Z`) - LAGOS_MS : Number.NaN;
}

// Spelled out here: a browser and the server can disagree on Intl's punctuation, which shows as a flicker on load.
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "10:40 today", "10:40 tomorrow", "10:40 on Thu 24 Dec". */
export function whenWords(iso: string, now: number): string {
  const field = toLagosField(Date.parse(iso));
  const time = field.slice(11);
  const day = field.slice(0, 10);
  if (day === toLagosField(now).slice(0, 10)) return `${time} today`;
  if (day === toLagosField(now + 24 * 60 * MINUTE).slice(0, 10)) return `${time} tomorrow`;
  return `${time} on ${dayWords(iso)}`;
}

/** "10:40", on a Nigerian clock. */
export const clockWords = (iso: string) => toLagosField(Date.parse(iso)).slice(11);

export function dayWords(iso: string): string {
  const d = new Date(Date.parse(iso) + LAGOS_MS);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export interface CloseChoice {
  label: string;
  at: number;
}

/** Closing times worth one tap, leaving out any that would cut a student's time short. */
export function closeChoices(opensAt: number, minutes: number): CloseChoice[] {
  const evening = (days: number) => fromLagosField(`${toLagosField(opensAt + days * 24 * 60 * MINUTE).slice(0, 10)}T20:00`);
  return [
    { label: "An hour after it opens", at: opensAt + 60 * MINUTE },
    { label: "8 pm that day", at: evening(0) },
    { label: "8 pm the next day", at: evening(1) },
    { label: "A week later", at: opensAt + 7 * 24 * 60 * MINUTE },
  ].filter((c) => c.at - opensAt >= minutes * MINUTE);
}
