import type { TestState } from "./schedule";

/** A class test as a student's lists show it. */
export interface TestCard {
  id: string;
  classId: string;
  title: string;
  subject: string;
  questions: number;
  minutes: number;
  opensAt: string;
  closesAt: string;
  state: Exclude<TestState, "draft">;
  mine: "not-started" | "working" | "handed-in" | "missed";
  /** When marks and answers appear for this student. */
  resultsAt: string;
  /** Set while time the teacher gave this student is running: when it ends. */
  moreTimeUntil: string | null;
  /** Time ran out before they handed it in. */
  ranOut: boolean;
  /** Only once the test has closed. */
  score: { right: number; total: number; percent: number } | null;
}

const DAY = 24 * 60 * 60_000;
/** Results stay on Home for this long after a test closes. */
const RESULT_DAYS = 3;

/**
 * The one class test a student's Home should mention: one they are in the middle of, then one open to them (the soonest
 * to close), then a fresh result, then one opening within a day. Null when there is nothing to say.
 */
export function noticeOf(classes: ReadonlyArray<{ tests: TestCard[] }>, now: number): TestCard | null {
  const all = classes.flatMap((c) => c.tests);
  const soonest = (cards: TestCard[], by: "closesAt" | "opensAt") => [...cards].sort((a, b) => a[by].localeCompare(b[by]))[0] ?? null;
  return (
    soonest(all.filter((t) => t.state === "open" && t.mine === "working"), "closesAt") ??
    soonest(all.filter((t) => t.state === "open" && t.mine === "not-started"), "closesAt") ??
    all.filter((t) => t.score && now - Date.parse(t.closesAt) < RESULT_DAYS * DAY).sort((a, b) => b.closesAt.localeCompare(a.closesAt))[0] ??
    soonest(all.filter((t) => t.state === "scheduled" && Date.parse(t.opensAt) - now < DAY), "opensAt")
  );
}
