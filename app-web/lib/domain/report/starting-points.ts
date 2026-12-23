import { listOf } from "@/lib/domain/placement/words";
import type { Audience } from "./types";

/** Where the placement check started a student in one subject. */
export interface StartingPoint {
  subject: string;
  /** The first lesson still ahead, or null when everything the class meets is behind them. */
  lesson: string | null;
  /** Nothing was placed past: they started with the first lesson. */
  fromBeginning: boolean;
  /** When the check was finished, ISO. */
  at: string;
}

const day = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" }).format(new Date(iso));

function where(point: StartingPoint): string {
  if (point.lesson === null) return `${point.subject} with every lesson for the class already behind`;
  return `${point.subject} at ${point.fromBeginning ? "the beginning, " : ""}“${point.lesson}”`;
}

/** One sentence: where the student started and when. Never a level or a score. Null when no check has been finished. */
export function startingPointsLine(points: readonly StartingPoint[], audience: Audience): string | null {
  if (points.length === 0) return null;
  const days = [...new Set(points.map((p) => day(p.at)))];
  const places = days.length === 1 ? `${listOf(points.map(where))}, on ${days[0]}` : listOf(points.map((p) => `${where(p)}, on ${day(p.at)}`));
  const skipped = points.some((p) => !p.fromBeginning);
  if (!skipped) return `${places}.`;
  return `${places}. ${audience === "parent" ? "Lessons before that were passed over after a short check. They do not count as studied." : "You can open the lessons before that any time."}`;
}
