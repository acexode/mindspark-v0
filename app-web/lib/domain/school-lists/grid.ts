/**
 * Text pasted from a spreadsheet, or a CSV file, as rows of cells. Nobody is asked what separates the columns: tabs come
 * from a spreadsheet, commas or semicolons from a CSV, and one name on each line from anywhere else.
 */
export type Grid = string[][];

export const MAX_ROWS = 2000;
export const MAX_COLUMNS = 40;
const MAX_CELL = 200;

type Separator = "\t" | "," | ";" | "|";

/** How many times a separator appears outside quotes on a line. */
function countOf(line: string, separator: string): number {
  let n = 0;
  let quoted = false;
  for (const c of line) {
    if (c === '"') quoted = !quoted;
    else if (c === separator && !quoted) n += 1;
  }
  return n;
}

/** The separator most lines share, or null for one thing on each line. A tab anywhere settles it: nobody types one. */
export function separatorOf(text: string): Separator | null {
  const lines = text.split(/\r\n|\r|\n/).filter((l) => l.trim()).slice(0, 200);
  if (lines.some((l) => l.includes("\t"))) return "\t";
  let best: Separator | null = null;
  let most = 0;
  for (const separator of [",", ";", "|"] as const) {
    const having = lines.filter((l) => countOf(l, separator) > 0).length;
    if (having > most && having >= lines.length * 0.4) {
      best = separator;
      most = having;
    }
  }
  return best;
}

/** Spaces of every kind to one; what cannot be seen, out. */
export const tidyCell = (raw: string): string => raw.replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, MAX_CELL);

export function parseGrid(raw: string): Grid {
  const text = raw.replace(/^\uFEFF/, "");
  const separator = separatorOf(text);
  const rows: Grid = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endRow = () => {
    row.push(cell);
    rows.push(row);
    row = [];
    cell = "";
  };
  for (let i = 0; i < text.length && rows.length < MAX_ROWS; i += 1) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (c === '"' && separator && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (c === separator) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i += 1;
      endRow();
    } else cell += c;
  }
  if ((cell || row.length > 0) && rows.length < MAX_ROWS) endRow();
  return cleanGrid(rows);
}

/** Blank rows out, and every row as wide as the widest. Used for spreadsheets too. */
export function cleanGrid(rows: Grid): Grid {
  const tidy = rows.slice(0, MAX_ROWS).map((r) => r.slice(0, MAX_COLUMNS).map(tidyCell)).filter((r) => r.some(Boolean));
  const width = Math.max(0, ...tidy.map((r) => r.reduce((last, c, i) => (c ? i + 1 : last), 0)));
  return tidy.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? ""));
}
