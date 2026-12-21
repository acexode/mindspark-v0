import type { TeachBackState } from "@/lib/domain/teach-back/types";
import type { Audience } from "./types";

/** What the report says about Teach Me Back: lessons explained, badges, and the best few by name. */
export interface TeachBackReport {
  explained: number;
  badges: number;
  /** At most three: badges first, then the highest coverage, then the most recent. */
  lessons: Array<{ name: string; best: number; badge: boolean }>;
}

const SHOWN = 3;

/** Null when the student has never explained a lesson back, so the section is left off the page. */
export function teachBackSummary(state: TeachBackState | undefined, nameOf: (subtopicId: string) => string | null): TeachBackReport | null {
  const entries = Object.entries(state ?? {})
    .map(([id, record]) => ({ name: nameOf(id), best: record.best, badge: Boolean(record.badgeOn), lastOn: record.lastOn }))
    .filter((e): e is typeof e & { name: string } => e.name !== null);
  if (entries.length === 0) return null;
  const lessons = [...entries]
    .sort((a, b) => Number(b.badge) - Number(a.badge) || b.best - a.best || b.lastOn.localeCompare(a.lastOn))
    .slice(0, SHOWN)
    .map(({ name, best, badge }) => ({ name, best, badge }));
  return { explained: entries.length, badges: entries.filter((e) => e.badge).length, lessons };
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The section's heading and sentence. Student: second person. Parent: the student's name, plain and factual. */
export function teachBackWords(report: TeachBackReport, audience: Audience, studentName: string): { title: string; line: string } {
  const lessons = count(report.explained, "lesson", "lessons");
  const badges = report.badges > 0 ? ` and earned ${count(report.badges, "Teaching Mastery badge", "Teaching Mastery badges")}` : "";
  if (audience === "parent") {
    const name = studentName.trim() || "The student";
    return { title: "Explaining lessons back", line: `${name} explained ${lessons} in their own words in Teach Me Back${badges}.` };
  }
  return { title: "Lessons you explained", line: `You explained ${lessons} in your own words${badges}.` };
}
