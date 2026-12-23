import "server-only";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { hitsFromEvidence, recordHits } from "@/lib/domain/misconceptions/detect";
import { readMisconceptionMap } from "@/lib/domain/misconceptions/summary";
import type { StatusChange } from "@/lib/domain/misconceptions/types";
import { localDate } from "@/lib/domain/student/activity";
import type { StudentProfile } from "@/lib/domain/student/types";
import { logEvidence } from "@/lib/server/evidence/store";
import { updateProfile } from "@/lib/server/profile/store";
import { hitLookup } from "./catalogue";

const LOGGED = new Set(["suspected", "confirmed", "resolved", "dismissed"]);

/** Status changes as evidence events. "checking" and "noticed" are steps inside the machine, not worth a line. */
export function statusEvents(changes: readonly StatusChange[], at = new Date().toISOString()): EvidenceEvent[] {
  return changes.flatMap((c) =>
    LOGGED.has(c.to) ? [{ k: "misconception" as const, at, id: c.id, status: c.to as "suspected" | "confirmed" | "resolved" | "dismissed" }] : [],
  );
}

/**
 * Called at every answer choke point after the evidence write, with the events just logged: a wrong answer (or a
 * wrong worked-example prediction) whose option maps to a misconception becomes a hit, which may make it suspected.
 * Nothing shows mid-question: the student sees a suspicion at the end of the session. Like `logEvidence`, it never
 * throws and never changes the answer's result; with nothing to record it does no I/O at all. `write` changes the
 * profile the events belong to: the one making this request, unless the caller says otherwise.
 */
export async function recordMisconceptions(profileId: string | null | undefined, events: readonly EvidenceEvent[], write: (updater: (current: StudentProfile) => StudentProfile) => Promise<unknown> = updateProfile): Promise<void> {
  if (!profileId || events.length === 0) return;
  try {
    const today = localDate();
    const hits = hitsFromEvidence(events, hitLookup, today);
    if (hits.length === 0) return;
    let changes: StatusChange[] = [];
    await write((profile) => {
      const result = recordHits(readMisconceptionMap(profile.misconceptions), hits, today);
      changes = result.changes;
      return { ...profile, misconceptions: result.map };
    });
    await logEvidence(profileId, statusEvents(changes));
  } catch (error) {
    console.warn(`[misconceptions] could not record a hit: ${(error as Error)?.name ?? "error"}`);
  }
}
