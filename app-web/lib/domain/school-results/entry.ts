import { missingParts, takesSubject } from "./work-out";
import type { Mark, Marks, ResultPart } from "./types";

/** Typing marks: what a cell's words mean, what a paste from a spreadsheet covers, and who still has a gap. */
export type Read = { ok: true; mark: Mark } | { ok: false; problem: string };

const ABSENT = /^(?:a|ab|abs|absent)\.?$/i;
const NUMBER = /^\d{1,3}(?:[.,]\d+)?$/;

/** "12", "12.5" or "12,5"; "Abs" for absent; nothing for no mark. */
export function readMark(raw: string, max: number): Read {
  const text = raw.trim();
  if (text === "" || text === "-" || text === "–") return { ok: true, mark: null };
  if (ABSENT.test(text)) return { ok: true, mark: "absent" };
  if (!NUMBER.test(text)) return { ok: false, problem: "Type a number, or Abs for absent." };
  const mark = Number(text.replace(",", "."));
  if (mark > max) return { ok: false, problem: `This part is out of ${max}.` };
  if (Math.round(mark * 10) / 10 !== mark) return { ok: false, problem: "Use one decimal place at most." };
  return { ok: true, mark };
}

/** The same rule for a mark a browser sent. */
export const isMark = (value: unknown, max: number): value is Mark => value === null || value === "absent" || (typeof value === "number" && value >= 0 && value <= max && Math.round(value * 10) / 10 === value);

export const markText = (mark: Mark | undefined): string => (mark === null || mark === undefined ? "" : mark === "absent" ? "Abs" : String(mark));

export interface Line {
  id: string;
  name: string;
  admissionNo: string | null;
}
export interface Paste {
  cells: Array<{ studentId: string; partKey: string; text: string }>;
  /** Names in the paste that are on no line, when it came with names. */
  unknown: string[];
  /** Lines of the paste below the end of the list. */
  over: number;
  /** Marks went to the names they came with, whatever the order. */
  byName: boolean;
  /** Columns to the right of the last part, a total perhaps, were left out. */
  wide: boolean;
  first?: string;
  last?: string;
}

/** Lines and columns as copied. A blank line is somebody with no mark, so unlike a class list none is thrown away. */
export const pastedCells = (text: string): string[][] =>
  text
    .replace(/\r\n?/g, "\n")
    .replace(/\n$/, "")
    .split("\n")
    .map((line) => line.split("\t").map((c) => c.trim()));

const words = (name: string) => name.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean).sort().join(" ");
const looksLikeMark = (text: string) => readMark(text, 1000).ok;

/**
 * Where each pasted cell goes. Marks alone fill down from the cell that was clicked. When they come with names or admission
 * numbers beside them, each goes to its own student instead: a spreadsheet is seldom in the same order as the register,
 * and marks one line out look perfectly normal.
 */
export function placePaste(text: string, at: { row: number; part: number }, lines: readonly Line[], parts: readonly ResultPart[]): Paste {
  let grid = pastedCells(text);
  // Headings copied along with the marks.
  if (grid.length > 1 && grid[0]!.every((c) => !looksLikeMark(c) || c === "") && grid[0]!.some(Boolean) && grid.slice(1).some((r) => r.some((c) => c && looksLikeMark(c)))) grid = grid.slice(1);
  const byNo = new Map(lines.flatMap((l) => (l.admissionNo ? [[l.admissionNo.toLowerCase(), l] as const] : [])));
  const byName = new Map<string, Line | null>();
  for (const l of lines) byName.set(words(l.name), byName.has(words(l.name)) ? null : l); // two of the same name: neither
  const find = (cell: string) => byNo.get(cell.toLowerCase()) ?? byName.get(words(cell)) ?? null;

  const width = Math.max(...grid.map((r) => r.length));
  /** Columns before the first that holds marks. One of numbers only counts as names if they are admission numbers. */
  const isNames = (c: number) => {
    const filled = grid.map((r) => r[c] ?? "").filter(Boolean);
    return filled.length > 0 && (filled.filter((x) => !looksLikeMark(x)).length > filled.length / 2 || filled.filter((x) => byNo.has(x.toLowerCase())).length > filled.length / 2);
  };
  let lead = 0;
  while (lead < width - 1 && isNames(lead)) lead += 1;

  const cells: Paste["cells"] = [];
  const unknown: string[] = [];
  const reached: number[] = [];
  let over = 0;
  grid.forEach((row, i) => {
    let to: number;
    if (lead > 0) {
      const names = row.slice(0, lead).filter(Boolean);
      const who = names.map(find).find(Boolean) ?? find(names.join(" "));
      if (!who) {
        if (names.length > 0) unknown.push(names.join(" "));
        return;
      }
      to = lines.indexOf(who);
    } else {
      to = at.row + i;
      if (to >= lines.length) {
        if (row.some(Boolean)) over += 1;
        return;
      }
    }
    row.slice(lead).forEach((cell, c) => {
      const part = parts[at.part + c];
      if (!part || !cell) return; // a blank in the spreadsheet never rubs out a mark that is already here
      cells.push({ studentId: lines[to]!.id, partKey: part.key, text: cell });
      reached.push(to);
    });
  });
  const wide = grid.some((row) => row.slice(lead + parts.length - at.part).some(Boolean));
  return { cells, unknown, over, wide, byName: lead > 0, first: lines[Math.min(...reached)]?.name, last: lines[Math.max(...reached)]?.name };
}

export interface Gaps {
  /** Takes the subject, but a part has no mark. */
  parts: Array<{ studentId: string; name: string; missing: ResultPart[] }>;
  /** No mark at all: the subject won't be on their card. */
  without: Array<{ studentId: string; name: string }>;
}

export function gapsIn(lines: ReadonlyArray<Pick<Line, "id" | "name">>, marks: Readonly<Record<string, Marks>>, parts: readonly ResultPart[]): Gaps {
  return {
    parts: lines.flatMap((l) => {
      const missing = missingParts(marks[l.id], parts);
      return missing.length > 0 ? [{ studentId: l.id, name: l.name, missing }] : [];
    }),
    without: lines.filter((l) => !takesSubject(marks[l.id], parts)).map((l) => ({ studentId: l.id, name: l.name })),
  };
}

/** A class test's score made to fit a part, to the nearest whole mark. */
export const scaledTo = (right: number, total: number, max: number): number => (total > 0 ? Math.round((right * max) / total) : 0);
