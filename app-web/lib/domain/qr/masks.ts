/** Rows of modules, true for dark. */
export type Matrix = boolean[][];

/** The eight patterns laid over the data so no code comes out blank, striped or looking like a corner square. */
export const MASKS: ReadonlyArray<(row: number, col: number) => boolean> = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

/** A corner square's dark-light rhythm with four light modules on one side: what a reader must not find in the data. */
const DECOYS = ["10111010000", "00001011101"];

function linePenalty(line: string): number {
  let score = 0;
  for (const run of line.match(/0+|1+/g) ?? []) if (run.length >= 5) score += run.length - 2;
  for (const decoy of DECOYS) for (let at = line.indexOf(decoy); at >= 0; at = line.indexOf(decoy, at + 1)) score += 40;
  return score;
}

/** How hard a finished code is to read (ISO/IEC 18004, 7.8.3): long runs, solid squares, decoys, too dark or light. */
export function penalty(m: Matrix): number {
  const size = m.length;
  const rows = m.map((row) => row.map((d) => (d ? "1" : "0")).join(""));
  const cols = m.map((_, c) => rows.map((row) => row[c]).join(""));
  let score = [...rows, ...cols].reduce((sum, line) => sum + linePenalty(line), 0);
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      if (m[r]![c] === m[r]![c + 1] && m[r]![c] === m[r + 1]![c] && m[r]![c] === m[r + 1]![c + 1]) score += 3;
    }
  }
  const dark = m.flat().filter(Boolean).length;
  return score + 10 * Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5);
}
