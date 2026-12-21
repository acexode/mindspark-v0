import type { DatabaseSync } from "node:sqlite";
import { upsertDoc } from "../../../lib/content/db";
import { programmeSchema, subjectSchema, type Programme, type Subject } from "../../../lib/content/schema";
import { toSubject, type CourseSpec } from "../undergrad-course";
import { DB_PROGRAMMES } from "./db-programmes";
import { MBBS_COURSES } from "./mbbs";
import { MCE_COURSES } from "./mce";

/**
 * The database-resident undergraduate course trees (MBBS, Mechanical Engineering) and their programmes, built from
 * the declarative specs in this folder. Used by `npm run content:db:catalogue` and by the Vitest global setup, which
 * builds a catalogue-only content.db when a fresh checkout has none (tests/global-setup.ts).
 */
export const CATALOGUE: CourseSpec[] = [...MBBS_COURSES, ...MCE_COURSES];

export interface CatalogueBuild {
  subjects: Subject[];
  programmes: Programme[];
  /** One line per course or programme that failed validation or clashed with another. */
  failures: string[];
}

export function buildCatalogue(specs: CourseSpec[] = CATALOGUE): CatalogueBuild {
  const seenSlugs = new Set<string>();
  const seenCodes = new Set<string>();
  const failures: string[] = [];
  const subjects: Subject[] = [];

  for (const spec of specs) {
    if (seenSlugs.has(spec.slug) || seenCodes.has(spec.code)) {
      failures.push(`duplicate slug/code: ${spec.slug} ${spec.code}`);
      continue;
    }
    seenSlugs.add(spec.slug);
    seenCodes.add(spec.code);
    const parsed = subjectSchema.safeParse(toSubject(spec));
    if (!parsed.success) {
      const issues = parsed.error.issues.slice(0, 5).map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
      failures.push(`${spec.code} ${spec.slug}\n      ${issues.join("\n      ")}`);
      continue;
    }
    subjects.push(parsed.data);
  }

  const programmes: Programme[] = [];
  for (const p of DB_PROGRAMMES) {
    const parsed = programmeSchema.safeParse(p);
    if (parsed.success) programmes.push(parsed.data);
    else failures.push(`programme ${p.slug}`);
  }
  return { subjects, programmes, failures };
}

/** Writes the trees in one transaction. Review status already in the database is kept. */
export function writeCatalogue(db: DatabaseSync, build: Pick<CatalogueBuild, "subjects" | "programmes">): void {
  db.exec("BEGIN");
  try {
    for (const p of build.programmes) upsertDoc(db, { kind: "programme", id: p.slug, data: p, preserveReview: true });
    for (const s of build.subjects) upsertDoc(db, { kind: "subject", id: s.id, subjectId: s.id, data: s, preserveReview: true });
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
