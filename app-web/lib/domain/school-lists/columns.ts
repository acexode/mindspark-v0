import type { Grid } from "./grid";
import { matchClass, type NamedClass } from "./match-class";
import { plain } from "./names";

/** What a column holds. "skip" is left out: it is never kept, or even sent to us. */
export const ROLES = ["name", "surname", "first", "other", "class", "arm", "admission", "skip"] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_WORDS: Record<Role, string> = { name: "Full name", surname: "Surname", first: "First name", other: "Other names", class: "Class", arm: "Arm", admission: "Admission number", skip: "Leave out" };

const HEADINGS: Array<[Role, RegExp]> = [
  ["surname", /^(sur ?name|last ?name|family ?name)$/],
  ["first", /^(first ?names?|given ?names?|fore ?names?)$/],
  ["other", /^(other ?names?|middle ?names?|others)$/],
  ["admission", /^(adm|admission|admn|reg|registration|matric|student|roll|exam)( ?(no|nos|num|number|id|code))?$|^id( ?(no|number))?$/],
  ["class", /^(class|current class|class ?name|form|grade|level|year|class (and|or) arm|class arm)$/],
  ["arm", /^(arm|stream|section|division|group)$/],
  ["name", /^((full|student|students|pupil|pupils|candidate) ?)?names?( of (the )?(students?|pupils?|candidates?))?( in full)?( surname first)?$|^(students?|pupils?)$/],
  ["skip", /^(s ?n|sn ?o|s ?no|no|nos|serial( ?(no|number))?|sex|gender|age|dob|date of birth|birth ?date|phone( ?(no|number))?|parents?.*|guardians?.*|address|email|religion|house|state.*|remarks?|signature|tel(ephone)?|total|status|height|blood.*|genotype|nin)$/],
];

export function headingRole(cell: string): Role | null {
  const text = plain(cell.replace(/[/._\-()#:&]+/g, " ")).replace(/\s+/g, " ").trim();
  return text ? (HEADINGS.find(([, is]) => is.test(text))?.[0] ?? null) : null;
}

/** A row that names columns: two known headings, or one alone in a one-column list. */
export function isHeadingRow(row: readonly string[]): boolean {
  const filled = row.filter(Boolean);
  const known = filled.filter((c) => headingRole(c) !== null);
  return known.length >= 2 ? known.length >= filled.length / 2 : filled.length === 1 && known.length === 1;
}

const GENDER = /^(m|f|male|female|boy|girl|b|g)$/i;
const WORDS = /^[\p{L}\p{M}'’.\-\s]+$/u;

/** With no headings, each column is told by what is in it. */
function guess(grid: Grid, classes: readonly NamedClass[]): Role[] {
  const width = grid[0]?.length ?? 0;
  const roles: Role[] = [];
  const named: number[] = [];
  for (let c = 0; c < width; c += 1) {
    // "1. Ada Obi" is a name numbered by hand.
    const cells = grid.map((r) => r[c]!.replace(/^\d{1,4}[.)]\s*(?=\p{L})/u, "")).filter(Boolean);
    const share = (test: (cell: string, i: number) => boolean) => cells.filter(test).length / Math.max(1, cells.length);
    let role: Role = "skip";
    if (cells.length === 0 || share((x) => GENDER.test(x)) > 0.6) role = "skip";
    else if (!roles.includes("class") && share((x) => matchClass(x, classes).ok) > 0.5) role = "class";
    else if (share((x, i) => /^\d{1,4}\.?$/.test(x) && Math.abs(Number.parseInt(x, 10) - i) <= 3) > 0.7) role = "skip";
    else if (!roles.includes("admission") && share((x) => /\d/.test(x) && !/\s\S+\s/.test(x) && !/^\+?\d{10,}$/.test(x) && !/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(x)) > 0.6 && new Set(cells).size > cells.length * 0.8) role = "admission";
    else if (share((x) => (WORDS.test(x) && x.length > 1) || matchClass(x, classes).ok) > 0.7 && (named.length > 0 || new Set(cells).size > cells.length * 0.4)) {
      named.push(c);
      role = "name";
    }
    roles.push(role);
  }
  // Two or three columns of words side by side are the parts of a name.
  const whole = named.filter((c) => grid.filter((r) => r[c]!.includes(" ")).length > grid.length * 0.6);
  if (named.length > 1 && whole.length === 0) named.forEach((c, i) => (roles[c] = (["surname", "first", "other"] as const)[i] ?? "skip"));
  else named.forEach((c) => (roles[c] = c === (whole[0] ?? named[0]) ? "name" : "skip"));
  return roles;
}

export interface Columns {
  roles: Role[];
  /** What each column was called, or null when the list had no headings. */
  headings: string[] | null;
  /** The row the headings were on, or -1. Rows above it are a title. */
  headingRow: number;
}

export function readColumns(grid: Grid, classes: readonly NamedClass[]): Columns {
  const headingRow = grid.slice(0, 15).findIndex(isHeadingRow);
  if (headingRow < 0) return { roles: guess(grid, classes), headings: null, headingRow };
  const headings = grid[headingRow]!;
  const taken = new Set<Role>();
  const roles = headings.map((h): Role => {
    const role = headingRole(h) ?? "skip";
    if (role === "skip" || taken.has(role)) return "skip";
    taken.add(role);
    return role;
  });
  // "Name" beside "Surname" means the first name; a column nobody named but full of names still counts when none was found.
  if (taken.has("name") && taken.has("surname") && !taken.has("first")) roles[roles.indexOf("name")] = "first";
  if (!roles.some((r) => r === "name" || r === "surname" || r === "first")) {
    const guessed = guess(grid.slice(headingRow + 1), classes);
    guessed.forEach((r, i) => (roles[i] === "skip" && (r === "name" || r === "surname" || r === "first" || r === "other") ? (roles[i] = r) : null));
  }
  return { roles, headings, headingRow };
}
