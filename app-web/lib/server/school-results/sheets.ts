import "server-only";
import { z } from "zod";
import { getCountry } from "@/lib/content/countries";
import { readSchemes, sameScheme, schemeErrors, schemeFor, schemesProblem, uncovered, usualSchemes, type SchemeErrors } from "@/lib/domain/school-results/scheme";
import type { ResultScheme, ResultSheet } from "@/lib/domain/school-results/types";
import type { SchoolClass } from "@/lib/domain/schools/types";
import { actorOf } from "@/lib/server/school-lists/access";
import type { SchoolPass } from "@/lib/server/schools/access";
import { record } from "@/lib/server/schools/log";
import { allOrNothing, lockSchool, type Outcome } from "@/lib/server/schools/outcome";
import { namedClasses } from "@/lib/server/schools/view";

/** The school's way of marking, and each class's sheet for the term, opened with a copy of it. */
const newId = () => crypto.randomUUID().slice(0, 8);

export interface SchemesView {
  /** The school's own, or its country's usual ones as a start. */
  schemes: ResultScheme[];
  /** Nothing has been saved yet: these are only suggestions. */
  suggested: boolean;
  levels: Array<{ id: string; name: string }>;
  uncovered: string[];
  /** Classes with marks this term, which keep the marking they started with. */
  started: string[];
}

export async function schemesView({ school, repo }: SchoolPass): Promise<SchemesView> {
  const country = getCountry(school.country);
  const classes = await namedClasses(school, repo);
  const has = country.classes.filter((l) => classes.some((c) => c.level === l.id) || schemeFor(school.schemes, l.id));
  const levels = (has.length > 0 ? has : country.classes).map(({ id, name }) => ({ id, name }));
  const suggested = school.schemes.length === 0;
  const schemes = suggested ? usualSchemes(country.results, levels.map((l) => l.id), newId) : school.schemes;
  const sheets = school.calendar ? await repo.sheets({ year: school.calendar.year, term: school.calendar.term }) : [];
  const open = sheets.filter((s) => s.status === "open");
  const marked = new Set((await repo.scores({ sheetIds: open.map((s) => s.id) })).map((s) => s.sheetId));
  const started = classes.filter((c) => open.some((s) => s.classId === c.id && marked.has(s.id))).map((c) => c.name);
  const without = suggested ? [] : uncovered(schemes, classes.map((c) => c.level));
  return { schemes, suggested, levels, uncovered: levels.filter((l) => without.includes(l.id)).map((l) => l.name), started };
}

const text = z.string().max(80);
const keyed = z.object({ key: z.string().max(60), name: text });
export const schemesSchema = z
  .array(
    z.object({
      id: z.string().max(60),
      name: text,
      levels: z.array(z.string().max(20)).max(20),
      parts: z.array(keyed.extend({ max: z.number() })).max(6),
      bands: z.array(z.object({ grade: text, min: z.number(), remark: text })).max(12),
      positions: z.boolean(),
      comparisons: z.boolean(),
      ratings: z.array(keyed.extend({ group: z.string().max(60).optional() })).max(24),
      ratingGroups: z.array(keyed).max(4).optional(),
      earlierTerms: z.boolean().optional(),
      overall: z.boolean().optional(),
    }),
  )
  .min(1)
  .max(6);

export type SaveSchemes = { ok: true; schemes: ResultScheme[]; kept: string[] } | { ok: false; message: string; errors?: SchemeErrors[] };

/**
 * Saves how the school marks. A class whose sheet is still empty takes the new way at once. One with marks in it, or handed
 * in, keeps the copy it was opened with, and `kept` names it.
 */
export async function saveSchemes(pass: SchoolPass, raw: unknown): Promise<SaveSchemes> {
  const sent = schemesSchema.safeParse(raw);
  if (!sent.success) return { ok: false, message: "Something in this page couldn't be read. Reload it and try again." };
  const country = getCountry(pass.school.country);
  const known = country.classes.map((c) => c.id);
  const next = readSchemes(sent.data, pass.school.schemes, newId);
  const errors = next.map((s) => schemeErrors(s, known));
  if (errors.some((e) => Object.keys(e).length > 0)) return { ok: false, message: "Look at the lines marked below.", errors };
  const clash = schemesProblem(next, (id) => country.classes.find((c) => c.id === id)?.name ?? id);
  if (clash) return { ok: false, message: clash };

  return allOrNothing(async () => {
    await lockSchool(pass.school.id);
    const { repo } = pass;
    const school = (await repo.school())!;
    await repo.changeSchool({ schemes: next });
    const kept: string[] = [];
    if (school.calendar) {
      const classes = await namedClasses(school, repo);
      for (const { id } of await repo.sheets({ year: school.calendar.year, term: school.calendar.term })) {
        const sheet = await repo.sheetById(id, { lock: true });
        const klass = classes.find((c) => c.id === sheet?.classId);
        const scheme = klass && schemeFor(next, klass.level);
        if (!sheet || !klass || !scheme || sheet.status === "published" || sameScheme(sheet.scheme, scheme)) continue;
        const begun = sheet.status !== "open" || Object.keys(sheet.handedIn).length > 0 || (await repo.scores({ sheetIds: [id] })).length > 0;
        if (begun) kept.push(klass.name);
        else await repo.changeSheet(id, { scheme });
      }
    }
    await record({ action: "scheme-changed", said: `${school.schemes.length === 0 ? "Set" : "Changed"} how results are marked`, actor: actorOf(pass), schoolId: school.id });
    return { schemes: next, kept: classesInOrder(kept) };
  });
}
const classesInOrder = (names: string[]) => [...names].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));

/** Why results can't be entered yet, if they can't. */
export type NotReady = "no-calendar" | "no-scheme";
export const notReady = ({ school }: Pick<SchoolPass, "school">): NotReady | null => (school.schemes.length === 0 ? "no-scheme" : !school.calendar ? "no-calendar" : null);

/** This term's sheets for these classes, opening any that nobody has opened yet. A class no scheme covers has none. */
export async function currentSheets({ school, repo }: SchoolPass, classes: ReadonlyArray<Pick<SchoolClass, "id" | "level">>): Promise<ResultSheet[]> {
  if (!school.calendar || school.status !== "approved") return [];
  const { year, term } = school.calendar;
  const wanted = new Set(classes.map((c) => c.id));
  const there = (await repo.sheets({ year, term })).filter((s) => wanted.has(s.classId));
  const missing = classes.filter((c) => !there.some((s) => s.classId === c.id));
  if (missing.length === 0) return there;
  const opened: Outcome<{ sheets: ResultSheet[] }> = await allOrNothing(async () => {
    await lockSchool(school.id); // the way of marking can't change between reading it and copying it
    const schemes = (await repo.school())!.schemes;
    const sheets: ResultSheet[] = [];
    for (const c of missing) {
      const scheme = schemeFor(schemes, c.level);
      if (scheme) sheets.push(await repo.openSheet({ classId: c.id, year, term, scheme }));
    }
    return { sheets };
  });
  return opened.ok ? [...there, ...opened.sheets] : there;
}
