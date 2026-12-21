import { CURRENT_EXPORT_VERSION } from "./format";
import { payloadV1Schema, type ExportPayload } from "./payload";

/**
 * Older files are brought up to the current shape one version at a time before they are checked. Version 1 is the
 * first, so there is nothing to migrate yet; when version 2 changes the payload, add `1: (v1) => v2` here and keep
 * the version 1 test file in `portable.test.ts` passing. Steps work on `unknown`: the result is validated afterwards.
 */
type Step = (previous: unknown) => unknown;
const STEPS: Record<number, Step> = {};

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
