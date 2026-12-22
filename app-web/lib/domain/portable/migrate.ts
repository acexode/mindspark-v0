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
 */
type Step = (previous: unknown) => unknown;
const STEPS: Record<number, Step> = {
  1: (v1) => v1,
  2: (v2) => v2,
  // Version 4: challenges, arena and viva sessions (round 8). Optional, nothing to change.
  3: (v3) => v3,
};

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
