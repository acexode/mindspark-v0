import { z } from "zod";
import { MISCONCEPTION_STATUSES, type MisconceptionMap, type MisconceptionState } from "./types";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const conf = z.union([z.literal(1), z.literal(2), z.literal(3)]);

const stateSchema = z.object({
  status: z.enum(MISCONCEPTION_STATUSES),
  hits: z.array(z.object({ q: z.string().min(1).max(200), on: day, conf: conf.optional(), weak: z.literal(true).optional() })).max(20),
  since: day,
  reason: z.string().max(400),
  check: z
    .object({
      questionIds: z.array(z.string().min(1).max(200)).max(10),
      answers: z.array(z.object({ q: z.string().min(1).max(200), ok: z.boolean(), pattern: z.boolean() })).max(10),
      startedOn: day,
    })
    .optional(),
  nextCheckOn: day.optional(),
  rightInARow: z.union([z.literal(0), z.literal(1)]).optional(),
  lastFollowUpOn: day.optional(),
  guidedOn: day.optional(),
  snoozedUntil: day.optional(),
});

/**
 * The stored map, checked entry by entry: a profile from an imported file only had to be a plain object, so an entry
 * that does not parse is dropped rather than trusted. Ids must look like catalogue ids.
 */
export function readMisconceptionMap(value: unknown): MisconceptionMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const map: MisconceptionMap = {};
  for (const [id, entry] of Object.entries(value as Record<string, unknown>)) {
    if (!/^(sec|ug)\.[a-z0-9-]+\.mc\.[a-z0-9-]+$/.test(id)) continue;
    const parsed = stateSchema.safeParse(entry);
    if (parsed.success) map[id] = parsed.data as MisconceptionState;
  }
  return map;
}

export interface PatternGroups {
  /** Suspected or being checked: not a verdict yet. */
  suspected: string[];
  confirmed: string[];
  /** Put right: kept as encouragement. */
  resolved: string[];
}

/** The Patterns tab's three groups, newest first. Dismissed and merely noticed ones are not listed. */
export function groupPatterns(map: MisconceptionMap): PatternGroups {
  const byNewest = Object.entries(map).sort((a, b) => b[1].since.localeCompare(a[1].since) || a[0].localeCompare(b[0]));
  const pick = (...statuses: string[]) => byNewest.filter(([, s]) => statuses.includes(s.status)).map(([id]) => id);
  return { suspected: pick("suspected", "checking"), confirmed: pick("confirmed"), resolved: pick("resolved") };
}

/** For the report: the patterns being worked on (confirmed only: a suspicion is not shown to a parent) and how many are put right. */
export function reportPatterns(map: MisconceptionMap): { working: string[]; resolved: number } {
  const groups = groupPatterns(map);
  return { working: groups.confirmed, resolved: groups.resolved.length };
}
