import type { MathJson } from "@/lib/domain/maths-workspace/engine";

/**
 * Reads a piece of maths typed on one line ("3/8", "2√5", "36pi", "(x+3)(x-2)", "2.5 x 10^4") and works it out.
 * Used for the answers in the exam question files and for what a student types, so both are read the same way.
 * Letters stand for one-letter variables. Never `eval`.
 */
export type Vars = Readonly<Record<string, number>>;
export interface Maths {
  at: (vars: Vars) => number;
  letters: ReadonlySet<string>;
  /** As it was read, for showing back to the student: "10/2pi" comes out as ten halves times pi. */
  latex: string;
  /** As it was written, nothing worked out, for judging its form (maths-workspace/rewrite-form.ts). */
  json: MathJson;
}

const SUPERSCRIPTS: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-" };
const FUNCTIONS: Record<string, (n: number) => number> = { sqrt: Math.sqrt, cbrt: Math.cbrt };

/** Any way of typing it, brought to one: no spaces, * and / for times and divide, sqrt and pi in letters. */
export function tidy(text: string): string {
  return text
    .replace(/sqrt|cbrt|pi/gi, (word) => word.toLowerCase())
    .replace(/[½¼¾]/g, (c) => ` ${{ "½": "1/2", "¼": "1/4", "¾": "3/4" }[c]}`)
    .trim()
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (run) => `^(${[...run].map((c) => SUPERSCRIPTS[c]).join("")})`)
    .replace(/[−–]/g, "-")
    .replace(/[·×]|(?<=\d)\s*[xX]\s*(?=10\s*\^)/g, "*")
    .replace(/÷/g, "/")
    .replace(/∛/g, "cbrt")
    .replace(/√/g, "sqrt")
    .replace(/π/g, "pi")
    // "3 1/2" is a mixed number, "12 000" a thousand separator, and any other gap between digits a mistake.
    .replace(/(\d+)\s+(\d+)\s*\/\s*(\d+)/g, "$1&$2/$3")
    .replace(/(\d)[,\s](?=\d{3}(?!\d))/g, "$1")
    .replace(/(?<=\d)\s+(?=[\d.])/g, "#")
    .replace(/\s+/g, "");
}

interface Node {
  at: (vars: Vars) => number;
  latex: string;
  json: MathJson;
}

/** A fraction's own line groups what is on it, so a bracket round the whole of it is not drawn. */
const inFraction = (latex: string) => (/^\\left\(((?!\\left\().)*\\right\)$/.test(latex) ? latex.slice(6, -7) : latex);
const joint = (a: string, b: string, written: boolean) => (/^[\d.]/.test(b) || (written && /\d$/.test(a) && /^\\frac/.test(b)) ? `${a} \\times ${b}` : `${a}${/[a-z]$/i.test(a) && /^[a-z]/i.test(b) ? " " : ""}${b}`);

class Reader {
  private i = 0;
  readonly letters = new Set<string>();
  constructor(private readonly text: string) {}

  read(): Node | null {
    const node = this.sum();
    return node && this.i === this.text.length ? node : null;
  }

  private peek = () => this.text[this.i] ?? "";
  private take(c: string): boolean {
    if (this.peek() !== c) return false;
    this.i++;
    return true;
  }

  private sum(): Node | null {
    let left = this.product();
    while (left && (this.peek() === "+" || this.peek() === "-")) {
      const minus = this.text[this.i++] === "-";
      const [a, b] = [left, this.product()];
      if (!b) return null;
      left = {
        at: minus ? (v) => a.at(v) - b.at(v) : (v) => a.at(v) + b.at(v),
        latex: `${a.latex} ${minus ? "-" : "+"} ${b.latex}`,
        json: [minus ? "Subtract" : "Add", a.json, b.json],
      };
    }
    return left;
  }

  /** Letters and brackets side by side are multiplied: 2x, 3(x + 1), (x + 1)(x − 2). */
  private product(): Node | null {
    let left = this.signed();
    while (left) {
      const c = this.peek();
      const divide = c === "/";
      if (divide || c === "*") this.i++;
      else if (!/[a-z(]/i.test(c)) break;
      const [a, b] = [left, divide || c === "*" ? this.signed() : this.power()];
      if (!b) return null;
      left = divide
        ? { at: (v) => a.at(v) / b.at(v), latex: `\\frac{${inFraction(a.latex)}}{${inFraction(b.latex)}}`, json: ["Divide", a.json, b.json] }
        : { at: (v) => a.at(v) * b.at(v), latex: joint(a.latex, b.latex, c === "*"), json: ["Multiply", a.json, b.json] };
    }
    return left;
  }

  private signed(): Node | null {
    if (this.take("-")) {
      const node = this.signed();
      return node && { at: (v) => -node.at(v), latex: `-${node.latex}`, json: typeof node.json === "number" ? -node.json : ["Negate", node.json] };
    }
    this.take("+");
    return this.power();
  }

  private power(): Node | null {
    const base = this.atom();
    if (!base || !this.take("^")) return base;
    const index = this.signed();
    return index && { at: (v) => base.at(v) ** index.at(v), latex: `${/^\\(frac|sqrt)/.test(base.latex) ? `\\left(${base.latex}\\right)` : base.latex}^{${inFraction(index.latex)}}`, json: ["Power", base.json, index.json] };
  }

  private atom(): Node | null {
    if (this.take("(")) {
      const inside = this.sum();
      return inside && this.take(")") ? { ...inside, latex: `\\left(${inside.latex}\\right)` } : null;
    }
    const rest = this.text.slice(this.i);
    const mixed = /^(\d+)&(\d+)\/(\d+)/.exec(rest);
    if (mixed) {
      this.i += mixed[0].length;
      const [whole, top, bottom] = [Number(mixed[1]), Number(mixed[2]), Number(mixed[3])];
      return { at: () => whole + top / bottom, latex: `${whole}\\tfrac{${top}}{${bottom}}`, json: ["Divide", whole * bottom + top, bottom] };
    }
    const number = /^(\d+(\.\d*)?|\.\d+)/.exec(rest)?.[0];
    if (number) {
      this.i += number.length;
      const n = Number(number);
      return { at: () => n, latex: number.startsWith(".") ? `0${number}` : number, json: n };
    }
    for (const [name, fn] of Object.entries(FUNCTIONS)) {
      if (!rest.startsWith(name)) continue;
      this.i += name.length;
      const inside = this.atom();
      const cube = name === "cbrt";
      return inside && { at: (v) => fn(inside.at(v)), latex: `\\sqrt${cube ? "[3]" : ""}{${inFraction(inside.latex)}}`, json: cube ? ["Root", inside.json, 3] : ["Sqrt", inside.json] };
    }
    if (rest.startsWith("pi")) {
      this.i += 2;
      return { at: () => Math.PI, latex: "\\pi", json: "Pi" };
    }
    const letter = /^[a-z]/i.exec(rest)?.[0];
    if (!letter) return null;
    this.i++;
    this.letters.add(letter);
    return { at: (v) => v[letter] ?? Number.NaN, latex: letter, json: letter };
  }
}

/** Null when it cannot be read. */
export function readMaths(text: string): Maths | null {
  const reader = new Reader(tidy(text));
  const node = reader.read();
  return node && { ...node, letters: reader.letters };
}

/** The value of something with no letters in it, or null. */
export function readNumber(text: string): number | null {
  const maths = readMaths(text);
  if (!maths || maths.letters.size > 0) return null;
  const n = maths.at({});
  return Number.isFinite(n) ? n : null;
}
