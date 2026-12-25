import { CURRENT_EXPORT_VERSION } from "./format";
import { payloadV1Schema, type ExportPayload } from "./payload";

/**
 * Older files are brought up to the current shape one version at a time before they are checked. When a version
 * changes the payload, add `n: (vn) => vn+1` here and keep the version 1 test file in `portable.test.ts` passing.
 * Steps work on `unknown`: the result is validated afterwards.
 *
 * Version 2 added the profile's `academics` (university results and CGPA target), `termResults` (school terms and
 * WAEC/NECO targets) and `memory`. All are optional, so a version 1 payload is already a valid version 2 one.
 *
 * Version 3 added the profile's `misconceptions` (the misconception check's statuses, plan 3.2). Optional too: a
 * version 2 file simply has no patterns yet, and the student starts with none.
 * It also added `labs` (virtual lab attempts), likewise optional, so the step changes nothing.
 *
 * Version 4 added the profile's `challenges` (real-world challenges in progress and finished runs). Optional: a
 * version 3 file has none yet, so the step changes nothing.
 * It also added the profile's `arena` (ratings, personal bests, weekly cards). Optional: a version 3 file has no
 * Arena history and the student starts unrated.
 * It also added `viva`: viva and interview practice sessions, in their own store (optional too).
 * It also added homework sessions (`sessions.homework`, plan 4.6): a version 3 file has none, so the step adds an
 * empty list.
 *
 * Version 5 added `boards` (drawing boards, in their own store) and the profile's `constructions` (which
 * ruler-and-compasses tasks are done). Both optional: an older file has none. It is a new version, not just a new
 * field, so that an older app says "made by a newer Mindspark" instead of quietly leaving the drawings out.
 *
 * Version 6 added `classes`: the classes the student is in and their marks in closed class tests, as a record to keep.
 * It is never restored: a class belongs to a teacher, and is joined with its code. Optional: an older file has none.
 *
 * Version 7 added the profile's `placement`: where the JSS2/JSS3 placement check started the student in each subject.
 * Optional: an older file has none, and the student may be offered the check. A new version for the same reason as 5: an
 * older app would leave it out without a word, and send the student back to the first lesson.
 *
 * Version 8 added sketches kept with a homework question (a `boards` link of kind "homework"). An older app does not know
 * that kind and would call the whole file damaged; now it says the file is from a newer Mindspark.
 *
 * Version 9 added report cards published by the student's school (`termResults.fromSchool`). Optional: an older file has
 * none. A new version so that an older app doesn't drop them without a word.
 *
 * Version 10 added IGCSE papers (`sessions["igcse-papers"]`) and the profile's `igcse` (papers taken, written questions
 * practised). A version 9 file has none, so the step adds an empty list.
 */
type Step = (previous: unknown) => unknown;
const STEPS: Record<number, Step> = {
  1: (v1) => v1,
  2: (v2) => v2,
  // Version 4: challenges, arena, viva and homework sessions (round 8). Only homework needs a default.
  3: (v3) => addSessions(v3, "homework"),
  4: (v4) => v4,
  5: (v5) => v5,
  6: (v6) => v6,
  7: (v7) => v7,
  8: (v8) => v8,
  9: (v9) => addSessions(v9, "igcse-papers"),
};

/** An empty list for a session store that did not exist yet. */
function addSessions(previous: unknown, store: "homework" | "igcse-papers"): unknown {
  if (!previous || typeof previous !== "object") return previous;
  const payload = previous as { sessions?: Record<string, unknown> };
  if (!payload.sessions || typeof payload.sessions !== "object") return previous;
  return { ...payload, sessions: { ...payload.sessions, [store]: payload.sessions[store] ?? [] } };
}

export type MigrateResult = { ok: true; payload: ExportPayload } | { ok: false; problem: "newer" | "invalid" };

export function migratePayload(version: number, raw: unknown, steps: Record<number, Step> = STEPS, current = CURRENT_EXPORT_VERSION): MigrateResult {
  if (version > current) return { ok: false, problem: "newer" };
  let value = raw;
  for (let v = version; v < current; v += 1) {
    const step = steps[v];
    if (!step) return { ok: false, problem: "invalid" };
    value = step(value);
  }
  const parsed = payloadV1Schema.safeParse(value);
  return parsed.success ? { ok: true, payload: parsed.data } : { ok: false, problem: "invalid" };
}
