import { readColumns, isHeadingRow, type Columns, type Role } from "./columns";
import type { Grid } from "./grid";
import { matchClass, type NamedClass } from "./match-class";
import { looksLike, MAX_ADMISSION, nameKey, nameProblem, nameWords, tidyName } from "./names";

/** One line of a list, as understood. Nothing is added until somebody has looked at these and said yes. */
export interface ListRow {
  /** Its place in the list, for keys. */
  key: number;
  name: string;
  classId: string | null;
  /** What the list said, when no class matched. */
  classSaid: string;
  /** Classes to offer first when unsure. */
  near: string[];
  admissionNo: string;
}

export interface ReadList {
  columns: Columns;
  rows: ListRow[];
}

export interface ReadOptions {
  roles?: readonly Role[];
  surnameFirst?: boolean;
}

const TOTALS = /^(grand )?total\b|^number (of|in)\b|^signature|^class teacher|^date\b/i;

/** Names, classes and numbers out of a list, whatever shape it came in. `roles` are the columns as somebody corrected them. */
export function readList(grid: Grid, classes: readonly NamedClass[], { roles, surnameFirst = true }: ReadOptions = {}): ReadList {
  const found = readColumns(grid, classes);
  const columns: Columns = { ...found, roles: found.roles.map((r, i) => roles?.[i] ?? r) };
  const at = (row: readonly string[], role: Role) => {
    const i = columns.roles.indexOf(role);
    return i < 0 ? "" : row[i]!;
  };
  const rows: ListRow[] = [];
  let heading: string | null = null;
  grid.forEach((row, i) => {
    if (i === columns.headingRow || isHeadingRow(row)) return;
    const filled = row.filter(Boolean);
    // A class alone on its line is the heading of the names under it, as a school with one sheet for each class has.
    if (filled.length === 1) {
      const said = filled[0]!.replace(/^class\s*[:\-]\s*/i, "");
      if (matchClass(said, classes).ok) {
        heading = said;
        return;
      }
    }
    if (i < columns.headingRow || TOTALS.test(filled[0] ?? "")) return;
    // Each on its own: a school that writes SURNAMES in capitals still means a name.
    const parts = [at(row, "surname"), at(row, "first"), at(row, "other")].map(tidyName);
    const [surname, first, other] = parts as [string, string, string];
    const name = tidyName(at(row, "name") || (surnameFirst ? [surname, first, other] : [first, other, surname]).filter(Boolean).join(" "));
    if (!name || !/\p{L}/u.test(name)) return;
    const own = [at(row, "class"), at(row, "arm")].filter(Boolean).join(" ");
    const said = own || heading || "";
    const match = matchClass(said, classes);
    rows.push({ key: i, name, classId: match.ok ? match.id : null, classSaid: match.ok ? "" : said, near: match.ok ? [] : match.near, admissionNo: at(row, "admission").slice(0, MAX_ADMISSION) });
  });
  return { columns, rows };
}

/* ------------------------------------------------ what needs a look */

export interface OnList {
  name: string;
  classId: string | null;
  admissionNo: string | null;
}

export type Note =
  /** Stops the row being added until it is put right. */
  | { kind: "stop"; field: "name" | "class" | "admission"; text: string }
  /** Probably somebody already here: left out unless it is ticked again. */
  | { kind: "double"; text: string }
  /** Worth a look, and added unless somebody takes it out: two people can share a name. */
  | { kind: "maybe"; text: string };

const admissionKey = (raw: string | null) => (raw ?? "").trim().toLowerCase();

/** Checks every row against the others and the names the school already has. Runs again on each correction, so it is one pass over each. */
export function checkRows(rows: readonly ListRow[], already: readonly OnList[], className: (id: string) => string): Map<number, Note[]> {
  const known = already.map((s) => ({ ...s, words: nameWords(s.name), key: nameKey(s.name) }));
  const knownByWord = index(known, (s) => s.words);
  const knownNo = new Map(known.filter((s) => s.admissionNo).map((s) => [admissionKey(s.admissionNo), s]));
  const read = rows.map((r) => ({ ...r, words: nameWords(r.name), id: nameKey(r.name) }));
  const readByWord = index(read, (r) => r.words);
  const firstNo = new Map<string, number>();
  const notes = new Map<number, Note[]>();

  for (const row of read) {
    const mine: Note[] = [];
    const problem = nameProblem(row.name);
    if (problem) mine.push({ kind: "stop", field: "name", text: problem });
    if (!row.classId) mine.push({ kind: "stop", field: "class", text: row.classSaid ? `No class matches “${row.classSaid}”.` : "Choose a class." });

    const no = admissionKey(row.admissionNo);
    const holder = no ? knownNo.get(no) : undefined;
    const samePerson = holder && (holder.key === row.id || looksLike(holder.words, row.words));
    if (samePerson) mine.push({ kind: "double", text: `Already on your list${holder.classId ? ` in ${className(holder.classId)}` : ""}, with this admission number.` });
    else if (holder) mine.push({ kind: "stop", field: "admission", text: `${holder.name} has this admission number.` });
    else if (no && firstNo.has(no)) mine.push({ kind: "stop", field: "admission", text: "Another row has this admission number." });
    if (no && !firstNo.has(no)) firstNo.set(no, row.key);

    if (!samePerson && row.words.length > 0) {
      const like = nearest(knownByWord, row.words, (s) => s.key === row.id && s.classId === row.classId, (s) => looksLike(s.words, row.words) && s.classId === row.classId);
      if (like) mine.push({ kind: "double", text: like.key === row.id ? `Already on your list${like.classId ? ` in ${className(like.classId)}` : ""}.` : `Looks like ${like.name}, already on your list.` });
      else {
        const elsewhere = (knownByWord.get(row.words[0]!) ?? []).find((s) => s.key === row.id);
        if (elsewhere) mine.push({ kind: "maybe", text: `Someone with this name is in ${elsewhere.classId ? className(elsewhere.classId) : "no class yet"}.` });
        const twin = nearest(readByWord, row.words, (r) => r.key < row.key && r.id === row.id && r.classId === row.classId, (r) => r.key < row.key && looksLike(r.words, row.words) && r.classId === row.classId && r.id !== row.id);
        if (twin) mine.push({ kind: "double", text: twin.id === row.id ? "In this list twice." : `Looks like ${twin.name}, higher up.` });
      }
    }
    if (mine.length > 0) notes.set(row.key, mine);
  }
  return notes;
}

function index<T>(list: readonly T[], words: (item: T) => readonly string[]): Map<string, T[]> {
  const byWord = new Map<string, T[]>();
  for (const item of list) for (const w of words(item)) byWord.set(w, [...(byWord.get(w) ?? []), item]);
  return byWord;
}

function nearest<T>(byWord: Map<string, T[]>, words: readonly string[], same: (item: T) => boolean, like: (item: T) => boolean): T | undefined {
  const near = words.flatMap((w) => byWord.get(w) ?? []);
  return near.find(same) ?? near.find(like);
}

export const stops = (notes: readonly Note[] | undefined): boolean => (notes ?? []).some((n) => n.kind === "stop");
export const doubles = (notes: readonly Note[] | undefined): boolean => (notes ?? []).some((n) => n.kind === "double");
