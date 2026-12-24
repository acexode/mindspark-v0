import { codewords, versionFor } from "./codewords";
import { MASKS, penalty, type Matrix } from "./masks";

/** Where the small alignment squares are centred, both ways, for versions 1 to 10. */
const ALIGNMENT = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

/** The remainder that makes a short number readable when some of its bits are lost (BCH). */
function withCheck(value: number, checkBits: number, generator: number): number {
  let rest = value << checkBits;
  for (let bit = 31 - Math.clz32(rest); bit >= checkBits; bit = 31 - Math.clz32(rest)) {
    rest ^= generator << (bit - checkBits);
    if (rest === 0) break;
  }
  return (value << checkBits) | rest;
}

interface Grid {
  dark: Matrix;
  /** Modules that are part of the frame, which data and masks leave alone. */
  fixed: Matrix;
}

function frame(version: number): Grid {
  const size = version * 4 + 17;
  const blank = () => Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const grid: Grid = { dark: blank(), fixed: blank() };
  const set = (r: number, c: number, dark: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    grid.dark[r]![c] = dark;
    grid.fixed[r]![c] = true;
  };
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [top, left] of [[3, 3], [3, size - 4], [size - 4, 3]] as const) {
    for (let dr = -4; dr <= 4; dr++) {
      for (let dc = -4; dc <= 4; dc++) {
        const ring = Math.max(Math.abs(dr), Math.abs(dc));
        set(top + dr, left + dc, ring !== 2 && ring !== 4);
      }
    }
  }
  const at = ALIGNMENT[version - 1]!;
  const last = at.length - 1;
  at.forEach((r, i) =>
    at.forEach((c, j) => {
      // The three corners already have their large squares.
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
    }),
  );
  drawFormat(grid, 0);
  if (version >= 7) {
    const bits = withCheck(version, 12, 0x1f25);
    for (let i = 0; i < 18; i++) {
      const on = ((bits >> i) & 1) === 1;
      const near = Math.floor(i / 3);
      const far = size - 11 + (i % 3);
      set(near, far, on);
      set(far, near, on);
    }
  }
  return grid;
}

/** The level and mask, written twice round the corner squares. Level M is 00, so only the mask is in the number. */
function drawFormat({ dark, fixed }: Grid, mask: number): void {
  const size = dark.length;
  const bits = withCheck(mask, 10, 0x537) ^ 0x5412;
  const set = (r: number, c: number, on: boolean) => {
    dark[r]![c] = on;
    fixed[r]![c] = true;
  };
  for (let i = 0; i < 15; i++) {
    const on = ((bits >> i) & 1) === 1;
    if (i < 8) set(i < 6 ? i : i + 1, 8, on);
    else set(8, i === 8 ? 7 : 14 - i, on);
    if (i < 8) set(8, size - 1 - i, on);
    else set(size - 15 + i, 8, on);
  }
  set(size - 8, 8, true);
}

/** Lays the codewords down in pairs of columns, up and down from the bottom right corner. */
function lay({ dark, fixed }: Grid, words: readonly number[]): void {
  const size = dark.length;
  let bit = 0;
  let up = true;
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = up ? size - 1 - step : step;
      for (const c of [right, right - 1]) {
        if (fixed[r]![c]) continue;
        dark[r]![c] = (((words[bit >> 3] ?? 0) >> (7 - (bit & 7))) & 1) === 1;
        bit++;
      }
    }
    up = !up;
  }
}

function masked(grid: Grid, mask: number): Matrix {
  const flips = MASKS[mask]!;
  const out: Grid = { dark: grid.dark.map((row, r) => row.map((d, c) => (grid.fixed[r]![c] ? d : d !== flips(r, c)))), fixed: grid.fixed.map((row) => [...row]) };
  drawFormat(out, mask);
  return out.dark;
}

/**
 * The QR code for a text, as rows of modules (true is dark), without its quiet zone. All eight masks are tried and the
 * easiest to read is kept. Null when the text is too long. `mask` is for tests, which compare every one of them.
 */
export function qrCode(text: string, mask?: number): Matrix | null {
  const bytes = new TextEncoder().encode(text);
  const version = versionFor(bytes.length);
  if (!version) return null;
  const grid = frame(version);
  lay(grid, codewords(bytes, version));
  if (mask !== undefined) return masked(grid, mask);
  return MASKS.map((_, i) => masked(grid, i)).reduce((best, next) => (penalty(next) < penalty(best) ? next : best));
}

/** The dark modules as one SVG path, a rectangle for each run, starting `quiet` modules in from the top left. */
export function qrPath(code: Matrix, quiet: number): string {
  let d = "";
  code.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (!row[c]) continue;
      const from = c;
      while (row[c + 1]) c++;
      d += `M${from + quiet} ${r + quiet}h${c - from + 1}v1h-${c - from + 1}z`;
    }
  });
  return d;
}
