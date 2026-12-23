import { waitingUntil } from "@/lib/domain/classes/extra-time";
import { clockWords, GRACE_MS, resultsAt, whenWords } from "@/lib/domain/classes/schedule";
import type { ClassTest } from "@/lib/domain/classes/types";
import type { LiveRow } from "@/lib/server/classes/results";

/** When a running test ends and its results appear, naming whoever has longer than the class. */
export function runningWords(test: ClassTest, rows: readonly LiveRow[], now: number): string {
  const closes = `Closes ${whenWords(test.closesAt, now)}`;
  const last = new Date(resultsAt(test) - GRACE_MS).toISOString();
  const waiting = waitingUntil(test, now) !== null;
  const later = rows.filter((r) => r.until && r.until > test.closesAt);
  const who = later.length === 1 ? `${later[0]!.name} has` : `${later.length} students have`;

  if (waiting) {
    return later.length > 0
      ? `Closed for the class. ${who} until ${clockWords(last)}, and results wait for that so no answers get passed on.`
      : `Everyone given extra time has finished. End it now to see the results, or they appear at ${clockWords(last)}.`;
  }
  if (now >= Date.parse(test.closesAt)) return "Taking in the last answers. Results appear in a few seconds.";
  if (last <= test.closesAt) return `${closes}. Results appear here half a minute later.`;
  return later.length > 0 ? `${closes}, but ${who} until ${clockWords(last)}. Everyone's results wait for that, so no answers get passed on.` : `${closes}. Results appear at ${clockWords(last)}, when the extra time you gave runs out.`;
}
