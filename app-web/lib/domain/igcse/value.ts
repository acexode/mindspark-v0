/**
 * Reads a piece of maths typed on one line ("3/8", "2√5", "36pi", "(x+3)(x-2)", "2.5 x 10^4") and works it out.
 * Used for the answers in the exam question files and for what a student types, so both are read the same way.
 * Letters stand for one-letter variables. Never `eval`.
 */
export type Vars = Readonly<Record<string, number>>;
export type Maths = { at: (vars: Vars) => number; letters: ReadonlySet<string> };

const SUPERSCRIPTS: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-" };
const FUNCTIONS: Record<string, (n: number) => number> = { sqrt: Math.sqrt, cbrt: Math.cbrt };

function tidy(text: string): string {
  return text
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (run) => `^(${[...run].map((c) => SUPERSCRIPTS[c]).join("")})`)
    .replace(/[−–]/g, "-")
    .replace(/[·×]|(?<=\d)\s*[xX]\s*(?=10\s*\^)/g, "*")
    .replace(/÷/g, "/")
    .replace(/∛/g, "cbrt")
    .replace(/√/g, "sqrt")
    .replace(/π/g, "pi")
    // "3 1/2" is a mixed number, "12 000" a thousand separator, and any other gap between digits a mistake.
    .replace(/(\d+)\s+(\d+)\s*\/\s*(\d+)/g, "($1+$2/$3)")
    .replace(/(\d)[,\s](?=\d{3}(?!\d))/g, "$1")
    .replace(/(?<=\d)\s+(?=[\d.])/g, "#")
    .replace(/\s+/g, "");
}

type Node = (vars: Vars) => number;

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
      left = minus ? (v) => a(v) - b(v) : (v) => a(v) + b(v);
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
      left = divide ? (v) => a(v) / b(v) : (v) => a(v) * b(v);
    }
    return left;
  }

  private signed(): Node | null {
    if (this.take("-")) {
      const node = this.signed();
      return node && ((v) => -node(v));
    }
    this.take("+");
    return this.power();
  }

  private power(): Node | null {
    const base = this.atom();
    if (!base || !this.take("^")) return base;
    const index = this.signed();
    return index && ((v) => base(v) ** index(v));
  }

  private atom(): Node | null {
    if (this.take("(")) {
      const inside = this.sum();
      return inside && this.take(")") ? inside : null;
    }
    const rest = this.text.slice(this.i);
    const number = /^(\d+(\.\d*)?|\.\d+)/.exec(rest)?.[0];
    if (number) {
      this.i += number.length;
      const n = Number(number);
      return () => n;
    }
    for (const [name, fn] of Object.entries(FUNCTIONS)) {
      if (!rest.startsWith(name)) continue;
      this.i += name.length;
      const inside = this.atom();
      return inside && ((v) => fn(inside(v)));
    }
    if (rest.startsWith("pi")) {
      this.i += 2;
      return () => Math.PI;
    }
    const letter = /^[a-z]/i.exec(rest)?.[0];
    if (!letter) return null;
    this.i++;
    this.letters.add(letter);
    return (v) => v[letter] ?? Number.NaN;
  }
}

/** Null when it cannot be read. */
export function readMaths(text: string): Maths | null {
  const reader = new Reader(tidy(text));
  const at = reader.read();
  return at && { at, letters: reader.letters };
}

/** The value of something with no letters in it, or null. */
export function readNumber(text: string): number | null {
  const maths = readMaths(text);
  if (!maths || maths.letters.size > 0) return null;
  const n = maths.at({});
  return Number.isFinite(n) ? n : null;
}
