/**
 * Reads a QR code back, for tests only. Written from the standard on its own terms and sharing nothing with
 * lib/domain/qr, so an encoder mistake cannot hide in it: it finds the version and mask from the picture, picks up the
 * codewords, checks every block divides cleanly by its generator, and decodes the bytes.
 */
type Module = 0 | 1;

/** Level M: total codewords, blocks, and error-correction codewords per block, for versions 1 to 10. */
const LEVEL_M = [[26, 1, 10], [44, 1, 16], [70, 1, 26], [100, 2, 18], [134, 2, 24], [172, 4, 16], [196, 4, 18], [242, 4, 22], [292, 5, 22], [346, 5, 26]] as const;

const flip = (mask: number, y: number, x: number): boolean => {
  const xy = x * y;
  return [(x + y) % 2, y % 2, x % 3, (x + y) % 3, ((y >> 1) + Math.trunc(x / 3)) % 2, (xy % 2) + (xy % 3), ((xy % 2) + (xy % 3)) % 2, ((xy % 3) + ((x + y) % 2)) % 2][mask] === 0;
};

function isFrame(version: number, size: number, y: number, x: number): boolean {
  if (x === 6 || y === 6) return true;
  if ((x < 9 && y < 9) || (x < 9 && y >= size - 8) || (y < 9 && x >= size - 8)) return true;
  if (version >= 7 && ((x < 6 && y >= size - 11) || (y < 6 && x >= size - 11))) return true;
  if (version === 1) return false;
  const far = size - 7;
  const centres = version < 7 ? [6, far] : [6, (6 + far) / 2, far];
  return centres.some((cy) => centres.some((cx) => !((cy === 6 && cx === 6) || (cy === 6 && cx === far) || (cy === far && cx === 6)) && Math.abs(y - cy) <= 2 && Math.abs(x - cx) <= 2));
}

function multiply(a: number, b: number): number {
  let out = 0;
  for (; b; b >>= 1) {
    if (b & 1) out ^= a;
    a = a & 128 ? ((a << 1) ^ 285) & 255 : a << 1;
  }
  return out;
}

export function readQr(code: ReadonlyArray<ReadonlyArray<boolean>>): { text: string; version: number; mask: number } {
  const size = code.length;
  const at = (y: number, x: number): Module => (code[y]![x] ? 1 : 0);
  const version = (size - 17) / 4;

  // The format, read twice: beside the top left square, and split between the other two.
  const first = [0, 1, 2, 3, 4, 5, 7, 8].map((x) => at(8, x)).concat([7, 5, 4, 3, 2, 1, 0].map((y) => at(y, 8)));
  const second = [1, 2, 3, 4, 5, 6, 7].map((n) => at(size - n, 8)).concat([8, 7, 6, 5, 4, 3, 2, 1].map((n) => at(8, size - n)));
  if (first.join() !== second.join()) throw new Error("the two copies of the format differ");
  const format = parseInt(first.join(""), 2) ^ 0b101010000010010;
  let rest = format;
  for (let i = 14; i >= 10; i--) if (rest & (1 << i)) rest ^= 0b10100110111 << (i - 10);
  if (rest !== 0) throw new Error("the format does not check");
  if (format >> 13 !== 0) throw new Error("not level M");
  const mask = (format >> 10) & 7;
  if (at(size - 8, 8) !== 1) throw new Error("the dark module is missing");

  const bits: number[] = [];
  const columns = Array.from({ length: size }, (_, i) => size - 1 - i).filter((x) => x !== 6);
  for (let pair = 0; pair < columns.length; pair += 2) {
    for (let step = 0; step < size; step++) {
      const y = (pair / 2) % 2 === 0 ? size - 1 - step : step;
      for (const x of columns.slice(pair, pair + 2)) if (!isFrame(version, size, y, x)) bits.push(at(y, x) ^ (flip(mask, y, x) ? 1 : 0));
    }
  }
  const [total, blockCount, ec] = LEVEL_M[version - 1]!;
  const words = Array.from({ length: total }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8).join(""), 2));

  const dataTotal = total - blockCount * ec;
  const short = Math.floor(dataTotal / blockCount);
  const longFrom = blockCount - (dataTotal % blockCount);
  const blocks: number[][] = Array.from({ length: blockCount }, () => []);
  let next = 0;
  for (let i = 0; i <= short; i++) for (let b = 0; b < blockCount; b++) if (i < short || b >= longFrom) blocks[b]!.push(words[next++]!);
  const data = blocks.flat();
  for (let i = 0; i < ec; i++) for (const block of blocks) block.push(words[next++]!);
  for (const block of blocks) {
    for (let root = 1, i = 0; i < ec; i++, root = multiply(root, 2)) {
      if (block.reduce((sum, word) => multiply(sum, root) ^ word, 0) !== 0) throw new Error("a block does not check");
    }
  }

  const stream = data.map((w) => w.toString(2).padStart(8, "0")).join("");
  if (stream.slice(0, 4) !== "0100") throw new Error("not byte mode");
  const wide = version > 9 ? 16 : 8;
  const count = parseInt(stream.slice(4, 4 + wide), 2);
  const bytes = Uint8Array.from({ length: count }, (_, i) => parseInt(stream.slice(4 + wide + i * 8, 12 + wide + i * 8), 2));
  return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), version, mask };
}
