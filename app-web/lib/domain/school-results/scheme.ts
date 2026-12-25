import { textProblem, tidy } from "@/lib/domain/classes/words";
import { listWords } from "@/lib/domain/schools/staff-rules";
import { RATING_MAX, type GradeBand, type ResultPart, type ResultScheme } from "./types";

/** How a school marks: starting from what is usual in its country, checking what it typed, and finding the one for a class. */
export const LIMITS = { schemes: 6, parts: 6, bands: 12, ratings: 24, groups: 4, name: 30, partName: 24, grade: 4, remark: 24, rating: 32, group: 24 } as const;

/** What a browser sends: everything but the ids and keys it can't be trusted to make. An unknown one is given a new one. */
export type SchemeDraft = ResultScheme;

interface Usual {
  schemes: ReadonlyArray<{ name: string; levels: string[]; parts: Array<{ name: string; max: number }>; bands: GradeBand[] }>;
  ratings: readonly string[];
}

/** The country's usual ways of marking, for the classes this school has. Places start off; comparisons and ratings start on. */
export function usualSchemes(usual: Usual, levels: readonly string[], newId: () => string): ResultScheme[] {
  return usual.schemes.flatMap((s) => {
    const ours = s.levels.filter((l) => levels.includes(l));
    if (ours.length === 0) return [];
    return [{ id: newId(), name: s.name, levels: ours, parts: s.parts.map((p) => ({ key: newId(), ...p })), bands: s.bands.map((b) => ({ ...b })), positions: false, comparisons: true, ratings: usual.ratings.map((name) => ({ key: newId(), name })) }];
  });
}

export const schemeFor = (schemes: readonly ResultScheme[], level: string): ResultScheme | null => schemes.find((s) => s.levels.includes(level)) ?? null;
/** Levels the school has classes at that no scheme covers yet. */
export const uncovered = (schemes: readonly ResultScheme[], levels: readonly string[]): string[] => levels.filter((l) => !schemeFor(schemes, l));

const twice = (names: readonly string[]) => names.find((n, i) => names.findIndex((m) => m.toLowerCase() === n.toLowerCase()) !== i);

/** Field -> what is wrong. Fields are "name", "levels", "parts", "bands", "ratings", or one line of them: "parts.0", "bands.2". */
export type SchemeErrors = Record<string, string>;

export function schemeErrors(s: ResultScheme, levels: readonly string[]): SchemeErrors {
  const errors: SchemeErrors = {};
  const name = textProblem(s.name, "The name", LIMITS.name);
  if (name) errors.name = name;
  if (s.levels.length === 0) errors.levels = "Choose at least one class.";
  else if (s.levels.some((l) => !levels.includes(l))) errors.levels = "Choose from the school's own classes.";

  if (s.parts.length === 0) errors.parts = "Add at least one part, such as an exam.";
  s.parts.forEach((p, i) => {
    if (!p.name) errors[`parts.${i}`] = "Give this part a name.";
    else if (p.name.length > LIMITS.partName) errors[`parts.${i}`] = `Use ${LIMITS.partName} characters at most.`;
    else if (!Number.isInteger(p.max) || p.max < 1 || p.max > 100) errors[`parts.${i}`] = `Say how many marks ${p.name} is out of: a whole number from 1 to 100.`;
  });
  const sum = s.parts.reduce((n, p) => n + (Number.isFinite(p.max) ? p.max : 0), 0);
  const same = twice(s.parts.map((p) => p.name).filter(Boolean));
  if (same) errors.parts ??= `Two parts are called ${same}. Give each its own name.`;
  if (sum !== 100) errors.parts ??= `The parts add up to ${sum}. They must add up to 100.`;

  if (s.bands.length < 2) errors.bands = "Add at least two grades.";
  s.bands.forEach((b, i) => {
    const above = s.bands[i - 1];
    if (!b.grade || b.grade.length > LIMITS.grade) errors[`bands.${i}`] = `Give this grade a short name, ${LIMITS.grade} characters at most.`;
    else if (!Number.isInteger(b.min) || b.min < 0 || b.min > 100) errors[`bands.${i}`] = `Say where ${b.grade} starts: a whole number from 0 to 100.`;
    else if (above && Number.isInteger(above.min) && b.min >= above.min) errors[`bands.${i}`] = `${b.grade} must start lower than ${above.grade}, which starts at ${above.min}.`;
    else if (!b.remark || b.remark.length > LIMITS.remark) errors[`bands.${i}`] = `Say in a word or two what ${b.grade} means.`;
  });
  const grade = twice(s.bands.map((b) => b.grade).filter(Boolean));
  if (grade) errors.bands ??= `Two grades are called ${grade}.`;
  if (s.bands.length > 0 && s.bands.at(-1)!.min !== 0) errors.bands ??= "The lowest grade must start at 0, so every mark has a grade.";

  s.ratings.forEach((r, i) => {
    if (!r.name || r.name.length > LIMITS.rating) errors[`ratings.${i}`] = `Name what is rated, in ${LIMITS.rating} characters at most.`;
  });
  const rating = twice(s.ratings.map((r) => r.name).filter(Boolean));
  if (rating) errors.ratings = `${rating} is there twice.`;
  s.ratingGroups?.forEach((g, i) => {
    if (!g.name || g.name.length > LIMITS.group) errors[`ratingGroups.${i}`] = `Give this heading a name, ${LIMITS.group} characters at most.`;
  });
  const heading = twice((s.ratingGroups ?? []).map((g) => g.name).filter(Boolean));
  if (heading) errors.ratings ??= `Two headings are called ${heading}.`;
  return errors;
}

/** A level in two groups, or groups with the same name. */
export function schemesProblem(schemes: readonly ResultScheme[], levelName: (id: string) => string): string | null {
  if (schemes.length === 0) return "Add at least one way of marking.";
  const all = schemes.flatMap((s) => s.levels);
  const both = [...new Set(all.filter((l, i) => all.indexOf(l) !== i))];
  if (both.length > 0) return `${listWords(both.map(levelName))} ${both.length === 1 ? "is" : "are"} in two groups. A class is marked one way.`;
  const same = twice(schemes.map((s) => s.name));
  return same ? `Two groups are called ${same}.` : null;
}

/**
 * What was sent, tidied, with ids and keys kept only where the school already has them. Marks hang on a part's key, so a
 * part that is renamed keeps its key and one that is new never takes an old one's.
 */
export function readSchemes(sent: readonly SchemeDraft[], before: readonly ResultScheme[], newId: () => string): ResultScheme[] {
  return sent.map((s) => {
    const old = before.find((b) => b.id === s.id);
    const keyIn = (list: ReadonlyArray<{ key: string }> | undefined, key: string) => (list?.some((x) => x.key === key) ? key : newId());
    // A heading with nothing under it is dropped.
    const groups = new Map((s.ratingGroups ?? []).filter((g) => s.ratings.some((r) => r.group === g.key)).map((g) => [g.key, { key: keyIn(old?.ratingGroups, g.key), name: tidy(g.name) }]));
    const rated = (r: SchemeDraft["ratings"][number]) => ({ key: keyIn(old?.ratings, r.key), name: tidy(r.name) });
    return {
      id: old?.id ?? newId(),
      name: tidy(s.name),
      levels: [...new Set(s.levels)],
      parts: s.parts.map((p): ResultPart => ({ key: keyIn(old?.parts, p.key), name: tidy(p.name), max: p.max })),
      bands: s.bands.map((b) => ({ grade: tidy(b.grade), min: b.min, remark: tidy(b.remark) })),
      positions: s.positions,
      comparisons: s.comparisons,
      // Under headings, a rating without one has nowhere to be printed, so it goes under the first.
      ratings: groups.size > 0 ? s.ratings.map((r) => ({ ...rated(r), group: (groups.get(r.group ?? "") ?? [...groups.values()][0]!).key })) : s.ratings.map(rated),
      ...(groups.size > 0 ? { ratingGroups: [...groups.values()] } : {}),
      ...(s.earlierTerms ? { earlierTerms: true } : {}),
      ...(s.overall ? { overall: true } : {}),
    };
  });
}

/** Without ids: whether two would mark a class the same way. */
export const sameScheme = (a: ResultScheme, b: ResultScheme): boolean => inOrder({ ...a, id: "", name: "", levels: [] }) === inOrder({ ...b, id: "", name: "", levels: [] });
/** As text with the fields always in the same order: the database hands them back in its own. */
const inOrder = (value: unknown) => JSON.stringify(value, (_, v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1))) : v));

/** The ratings under their headings, in order. One group without a heading when the school uses none. */
export function ratingSections<T extends { group?: string }>(ratings: readonly T[], groups: ReadonlyArray<{ key: string; name: string }> | undefined): Array<{ key: string; name: string | null; ratings: T[] }> {
  if (!groups?.length) return ratings.length > 0 ? [{ key: "", name: null, ratings: [...ratings] }] : [];
  return groups.map((g) => ({ ...g, ratings: ratings.filter((r) => r.group === g.key) }));
}

/** "1st test 20, 2nd test 20, Exam 60". */
export const partsWords = (parts: readonly ResultPart[]): string => parts.map((p) => `${p.name} ${p.max}`).join(", ");

export const isRating = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 1 && (value as number) <= RATING_MAX;
