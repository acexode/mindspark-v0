import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { lessonSchema, questionFileSchema } from "../../lib/content/schema";

/**
 * Corrections to the undergraduate course database, kept in git.
 *
 * content.db is too big to commit, so a correction made straight in it would be lost to everyone else. Each file in
 * content/db-fixes/ lists small changes (the old words and the new ones) which `npm run content:db:fix` makes in any copy
 * of the database. A change is made only where the old words are still there, so running it twice is safe and a unit
 * someone has rewritten since is left alone and reported.
 */

const fixSchema = z
  .object({
    kind: z.enum(["lesson", "questions"]),
    /** Id of the document: the lesson, or the question file. */
    doc: z.string().min(1),
    /** Where in the document. A list step is a position, or the id of the item: ["questions", "ug.x.q001", "options", "a", "text"]. */
    at: z.array(z.union([z.string(), z.number().int().min(0)])).min(1),
    from: z.unknown(),
    to: z.unknown(),
  })
  .strict()
  .refine((f) => f.from !== undefined && f.to !== undefined, "a fix needs both from and to");

export const fixFileSchema = z.object({ about: z.string().min(1), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), fixes: z.array(fixSchema).min(1) }).strict();

export type DbFix = z.infer<typeof fixSchema>;
export type FixOutcome = "applied" | "already" | "conflict";
export interface FixReport {
  applied: number;
  already: number;
  /** Documents this copy of the database does not hold (a bundle with fewer courses). */
  absent: number;
  conflicts: string[];
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function child(value: unknown, step: string | number): { holder: Record<string | number, unknown>; key: string | number } | null {
  if (Array.isArray(value)) {
    const key = typeof step === "number" ? step : value.findIndex((item) => (item as { id?: unknown } | null)?.id === step);
    return key >= 0 && key < value.length ? { holder: value as unknown as Record<number, unknown>, key } : null;
  }
  if (value && typeof value === "object" && typeof step === "string" && Object.hasOwn(value, step)) {
    return { holder: value as Record<string, unknown>, key: step };
  }
  return null;
}

/** One place in a document: every wording it has had, oldest first, and the one it should have now. */
interface Change {
  at: DbFix["at"];
  olds: unknown[];
  to: unknown;
}

/** The same words may be corrected again in a later file. Those become one change, so a copy at any stage ends up right. */
function joinRepeats(fixes: DbFix[]): Change[] {
  const byPlace = new Map<string, Change>();
  for (const fix of fixes) {
    const key = JSON.stringify(fix.at);
    const earlier = byPlace.get(key);
    if (earlier) Object.assign(earlier, { olds: [...earlier.olds, earlier.to, fix.from], to: fix.to });
    else byPlace.set(key, { at: fix.at, olds: [fix.from], to: fix.to });
  }
  return [...byPlace.values()];
}

/** Makes one change inside `data`. */
export function applyChange(data: unknown, fix: Change): FixOutcome {
  let spot = child(data, fix.at[0]);
  for (const step of fix.at.slice(1)) spot = spot && child(spot.holder[spot.key], step);
  if (!spot) return "conflict";
  const now = spot.holder[spot.key];
  if (same(now, fix.to)) return "already";
  if (!fix.olds.some((old) => same(now, old))) return "conflict";
  spot.holder[spot.key] = fix.to;
  return "applied";
}

/** The fix files in name order, which is the order they were written in (names start with the date). */
export function readFixFiles(dir: string): DbFix[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .flatMap((name) => {
      const parsed = fixFileSchema.safeParse(JSON.parse(readFileSync(path.join(dir, name), "utf8")));
      if (!parsed.success) throw new Error(`${name}: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`);
      return parsed.data.fixes;
    });
}

/** All or nothing: a document that would no longer be valid stops the whole run. With `dryRun` nothing is written. */
export function applyFixes(db: DatabaseSync, fixes: DbFix[], opts: { dryRun?: boolean } = {}): FixReport {
  const report: FixReport = { applied: 0, already: 0, absent: 0, conflicts: [] };
  const byDoc = new Map<string, DbFix[]>();
  for (const fix of fixes) {
    const key = `${fix.kind}\u0000${fix.doc}`;
    byDoc.set(key, [...(byDoc.get(key) ?? []), fix]);
  }
  const find = db.prepare("SELECT json FROM documents WHERE kind = ? AND id = ?");
  // A person checked the old words, not the new ones.
  const save = db.prepare(
    `UPDATE documents SET json = ?, updated_at = datetime('now'),
       review_status = CASE review_status WHEN 'human_verified' THEN 'ai_reviewed' ELSE review_status END
     WHERE kind = ? AND id = ?`,
  );
  db.exec("BEGIN");
  try {
    for (const list of byDoc.values()) {
      const { kind, doc } = list[0];
      const row = find.get(kind, doc) as { json: string } | undefined;
      if (!row) {
        report.absent += joinRepeats(list).length;
        continue;
      }
      const data: unknown = JSON.parse(row.json);
      let changed = 0;
      for (const fix of joinRepeats(list)) {
        const outcome = applyChange(data, fix);
        if (outcome === "conflict") report.conflicts.push(`${doc}: ${fix.at.join(" > ")}`);
        else if (outcome === "applied") changed++;
        else report.already++;
      }
      if (changed === 0) continue;
      const check = (kind === "lesson" ? lessonSchema : questionFileSchema).safeParse(data);
      if (!check.success) throw new Error(`${doc} would no longer be valid: ${check.error.issues[0]?.path.join(".")} ${check.error.issues[0]?.message}`);
      report.applied += changed;
      if (!opts.dryRun) save.run(JSON.stringify(data), kind, doc);
    }
    db.exec(opts.dryRun ? "ROLLBACK" : "COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return report;
}
