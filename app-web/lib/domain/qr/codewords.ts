/**
 * A QR code's content as codewords: the text as bytes, then the error correction that lets a phone read it through
 * glare or a crease. Level M (about 15% can be lost), byte mode, versions 1 to 10: up to 213 characters, far more
 * than a joining link needs. The numbers are from ISO/IEC 18004, tables 7 and 9.
 */
interface VersionSpec {
  /** Error-correction codewords in each block. */
  ec: number;
  /** Data codewords in each block, in order. */
  blocks: number[];
}

const VERSIONS: VersionSpec[] = [
  { ec: 10, blocks: [16] },
  { ec: 16, blocks: [28] },
  { ec: 26, blocks: [44] },
  { ec: 18, blocks: [32, 32] },
  { ec: 24, blocks: [43, 43] },
  { ec: 16, blocks: [27, 27, 27, 27] },
  { ec: 18, blocks: [31, 31, 31, 31] },
  { ec: 22, blocks: [38, 38, 39, 39] },
  { ec: 22, blocks: [36, 36, 36, 37, 37] },
  { ec: 26, blocks: [43, 43, 43, 43, 44] },
];

const total = (list: number[]) => list.reduce((a, b) => a + b, 0);
/** The length takes one byte up to version 9 and two after it; the mode takes half a byte. */
const lengthBits = (version: number) => (version < 10 ? 8 : 16);

/** The smallest version the bytes fit in, or null when they are too long. */
export function versionFor(byteCount: number): number | null {
  const i = VERSIONS.findIndex((v, at) => 4 + lengthBits(at + 1) + byteCount * 8 <= total(v.blocks) * 8);
  return i < 0 ? null : i + 1;
}

/** Powers of 2 in the field QR codes do their arithmetic in (256 elements, x⁸ + x⁴ + x³ + x² + 1), and back. */
const EXP: number[] = [];
const LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x = x & 0x80 ? (x << 1) ^ 0x11d : x << 1;
}
const times = (a: number, b: number) => (a === 0 || b === 0 ? 0 : EXP[(LOG[a]! + LOG[b]!) % 255]!);

/** (x − 1)(x − 2)(x − 4)… to `degree` factors, without its leading 1. */
function generator(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = [...poly, 0];
    poly.forEach((c, at) => (next[at + 1]! ^= times(c, EXP[i]!)));
    poly = next;
  }
  return poly.slice(1);
}

/** Reed–Solomon: what is left when the data, moved up, is divided by the generator. */
export function errorCorrection(data: readonly number[], count: number): number[] {
  const g = generator(count);
  const rest = new Array<number>(count).fill(0);
  for (const byte of data) {
    const lead = byte ^ rest.shift()!;
    rest.push(0);
    g.forEach((c, i) => (rest[i]! ^= times(c, lead)));
  }
  return rest;
}

function dataCodewords(bytes: Uint8Array, version: number): number[] {
  const room = total(VERSIONS[version - 1]!.blocks);
  const bits: number[] = [];
  const put = (value: number, width: number) => {
    for (let i = width - 1; i >= 0; i--) bits.push((value >> i) & 1);
  };
  put(0b0100, 4);
  put(bytes.length, lengthBits(version));
  for (const b of bytes) put(b, 8);
  put(0, Math.min(4, room * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const words: number[] = [];
  for (let i = 0; i < bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((n, b) => n * 2 + b, 0));
  for (let pad = 0xec; words.length < room; pad ^= 0xec ^ 0x11) words.push(pad);
  return words;
}

/** Every codeword in the order it is laid down: the blocks dealt out one codeword at a time, data first. */
export function codewords(bytes: Uint8Array, version: number): number[] {
  const { ec, blocks } = VERSIONS[version - 1]!;
  const words = dataCodewords(bytes, version);
  let from = 0;
  const data = blocks.map((size) => words.slice(from, (from += size)));
  const checks = data.map((block) => errorCorrection(block, ec));
  const deal = (rows: number[][]) => Array.from({ length: Math.max(...rows.map((r) => r.length)) }, (_, i) => rows.flatMap((r) => (i < r.length ? [r[i]!] : []))).flat();
  return [...deal(data), ...deal(checks)];
}
