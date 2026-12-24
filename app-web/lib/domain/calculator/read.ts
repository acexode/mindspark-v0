import * as X from "./exact";
import * as op from "./operate";
import { CalcError, type AngleMode, type Answer, type Hint, type Stored, type Token, type Value } from "./types";

/**
 * Reads a sum the way it is written on paper, and works it out.
 *
 *   sin 30 + cos 60      a function takes what stands next to it, and stops at + − × ÷
 *   sin(30 + 15)         or everything in its brackets
 *   sin² 30              the square of sin 30
 *   2π, 3√2, 2(4 + 1)    no × needed
 *   1 ÷ 2π               a product written without × belongs together: 1 ÷ (2π), as on a Casio
 *   √16 + 9              the line over the root shows what is under it
 *   3(4 + 5              a bracket left open is closed at the end
 *
 * One pass gives the answer and how to draw the line (what is raised, what is under a root), so the two cannot differ.
 */
export interface Span {
  from: number;
  to: number;
}
export interface Reading {
  /** Tokens drawn as a power. One inside another is raised twice. */
  raised: Span[];
  /** Tokens under a root's line. */
  rooted: Span[];
  /** Brackets the sum needs to say how it was read: 1 ÷ 2π gets one round the 2π. */
  implied: Span[];
  answer: Answer | null;
  error: CalcError | null;
}

type Fn = (v: Value, mode: AngleMode) => Value;
const FUNCTIONS: Record<string, Fn> = {
  sin: op.sin,
  cos: op.cos,
  tan: op.tan,
  "sin⁻¹": op.asin,
  "cos⁻¹": op.acos,
  "tan⁻¹": op.atan,
  log: (v) => op.log(v),
  ln: (v) => op.ln(v),
};
const TRIG = new Set(["sin", "cos", "tan"]);
const INVERSE: Record<string, string> = { sin: "sin⁻¹", cos: "cos⁻¹", tan: "tan⁻¹" };
const ROOTS: Record<string, number> = { "√": 2, "∛": 3 };
const POSTFIX: Record<string, (v: Value) => Value> = {
  "²": (v) => op.power(v, op.int(2)),
  "³": (v) => op.power(v, op.int(3)),
  "⁻¹": (v) => op.over(op.int(1), v),
  "!": op.factorial,
  "%": (v) => op.over(v, op.int(100)),
};
const CONSTANTS: Record<string, Value> = { π: { n: Math.PI, x: X.PI }, e: { n: Math.E, x: null }, ten: op.int(10) };
const isDigit = (t: Token | undefined): t is string => typeof t === "string" && /^[\d.]$/.test(t);
const isStored = (t: Token | undefined): t is Stored => typeof t === "object";
const NAMES: Record<string, string> = { "^": "the power", root: "the root", C: "nCr", P: "nPr", E: "×10" };
const say = (t: Token | undefined) => (typeof t === "string" ? (NAMES[t] ?? t) : (t?.label ?? ""));

class Reader {
  at = 0;
  raised: Span[] = [];
  rooted: Span[] = [];
  implied: Span[] = [];
  hints = new Set<Hint>();
  constructor(
    readonly tokens: Token[],
    readonly mode: AngleMode,
    /** What x stands for, when the line is a curve's rule. */
    readonly x: Value | null = null,
    readonly y: Value | null = null,
  ) {}

  get next(): Token | undefined {
    return this.tokens[this.at];
  }
  is(...kinds: string[]): boolean {
    return typeof this.next === "string" && kinds.includes(this.next);
  }
  take(): Token {
    return this.tokens[this.at++];
  }
  /** Keeps the span even when what is inside it is not finished, so a half-typed power is already raised. */
  span<T>(list: Span[], read: () => T): T {
    const span = { from: this.at, to: this.tokens.length };
    list.push(span);
    const out = read();
    span.to = this.at;
    return out;
  }

  whole(): Value {
    const v = this.sum();
    if (this.is(")")) throw new CalcError("There is a closing bracket with no opening one.");
    if (this.next !== undefined) throw new CalcError(`Something is missing before ${say(this.next)}.`);
    return v;
  }

  /** How many tokens the first value takes: all of them, when the line is one function and nothing else. */
  lengthOfFirst(): number {
    this.primary();
    return this.at;
  }

  sum(): Value {
    let v = this.product();
    while (this.is("+", "−")) {
      const plus = this.take() === "+";
      const from = this.at;
      const right = this.product();
      if (this.at - from >= 2 && this.tokens[this.at - 1] === "%" && this.tokens.slice(from, this.at - 1).every(isDigit)) this.hints.add("percent-of");
      v = plus ? op.plus(v, right) : op.minus(v, right);
    }
    return v;
  }

  product(): Value {
    let v = this.together();
    while (this.is("×", "÷")) {
      const divide = this.take() === "÷";
      const from = this.at;
      const right = this.together();
      if (divide && this.joined) this.implied.push({ from, to: this.at });
      v = divide ? op.over(v, right) : op.times(v, right);
    }
    return v;
  }

  /** Whether the last `together` was more than one value side by side. */
  joined = false;
  /** Values side by side (2π, 3 sin 30), with nCr and nPr between them. */
  together(): Value {
    let v = this.signed();
    let joined = false;
    for (;;) {
      if (this.is("C", "P")) {
        const ordered = this.take() === "P";
        v = op.choose(v, this.signed(), ordered);
      } else if (this.starts()) {
        v = op.times(v, this.raisedValue());
        joined = true;
      } else break;
    }
    this.joined = joined;
    return v;
  }

  starts(): boolean {
    const t = this.next;
    return isStored(t) || isDigit(t) || (typeof t === "string" && (t === "(" || t === "x" || t === "y" || t in CONSTANTS || t in FUNCTIONS || t in ROOTS));
  }

  /** −3² is −9: the sign waits for the power. */
  signed(): Value {
    if (this.is("−")) {
      this.take();
      return op.negate(this.signed());
    }
    if (this.is("+")) {
      this.take();
      return this.signed();
    }
    return this.raisedValue();
  }

  raisedValue(): Value {
    const from = this.at;
    let v = this.primary();
    for (;;) {
      if (typeof this.next === "string" && this.next in POSTFIX) v = POSTFIX[this.take() as string](v);
      else if (this.is("^")) {
        this.take();
        v = op.power(v, this.span(this.raised, () => this.exponent()));
      } else if (this.is("root")) {
        // The 3 of a cube root is written small, above the root.
        this.raised.push({ from, to: this.at });
        this.take();
        const k = v;
        v = op.root(k, this.span(this.rooted, () => this.underRoot()));
      } else return v;
    }
  }

  exponent(): Value {
    if (this.is("−")) {
      this.take();
      return op.negate(this.exponent());
    }
    const v = this.primary();
    if (!this.is("^")) return v;
    this.take();
    return op.power(v, this.span(this.raised, () => this.exponent()));
  }

  underRoot(): Value {
    if (!this.is("−")) return this.primary();
    this.take();
    return op.negate(this.underRoot());
  }

  primary(): Value {
    const t = this.next;
    if (t === undefined) throw this.missing();
    if (isStored(t)) {
      this.take();
      return t.value;
    }
    if (isDigit(t)) return this.number();
    if (t === "(") return this.bracket();
    if (t === "x") {
      if (!this.x) throw new CalcError("x only has a value on a graph.");
      this.take();
      return this.x;
    }
    if (t === "y") {
      if (!this.y) throw new CalcError("y only has a value on a graph.");
      this.take();
      return this.y;
    }
    if (t in CONSTANTS) {
      this.take();
      return CONSTANTS[t];
    }
    if (t in ROOTS) {
      this.take();
      return op.root(op.int(ROOTS[t]), this.span(this.rooted, () => this.underRoot()));
    }
    if (t in FUNCTIONS) return this.call();
    throw this.missing();
  }

  missing(): CalcError {
    const before = this.tokens[this.at - 1];
    if (this.next === undefined) return new CalcError(before === undefined ? "Type a sum first." : `Something is missing after ${say(before)}.`, true);
    if (this.is(")")) return new CalcError(before === "(" ? "There is nothing in the brackets." : `Something is missing after ${say(before)}.`);
    return new CalcError(before === undefined || before === "(" ? `Something is missing before ${say(this.next)}.` : `Something is missing between ${say(before)} and ${say(this.next)}.`);
  }

  number(): Value {
    let text = "";
    while (isDigit(this.next)) text += this.take();
    if ((text.match(/\./g) ?? []).length > 1) throw new CalcError("A number can have only one decimal point.");
    if (text === ".") throw new CalcError("Something is missing after the decimal point.", this.next === undefined);
    let v: Value = { n: Number(text), x: X.fromDecimal(text) };
    if (this.is("E")) {
      this.take();
      const by = this.span(this.raised, () => {
        const minus = this.is("−") && Boolean(this.take());
        if (!isDigit(this.next)) throw this.missing();
        let digits = "";
        while (isDigit(this.next)) digits += this.take();
        if (digits.includes(".")) throw new CalcError("The power of 10 must be a whole number.");
        return minus ? -Number(digits) : Number(digits);
      });
      v = by === 0 ? v : op.times(v, op.power(op.int(10), { n: by, x: X.whole(Number.isSafeInteger(by) ? by : 0) }));
    }
    return v;
  }

  bracket(): Value {
    this.take();
    const v = this.sum();
    if (this.is(")")) this.take();
    else if (this.next !== undefined) throw new CalcError(`Something is missing before ${say(this.next)}.`);
    return v;
  }

  call(): Value {
    let name = this.take() as string;
    const powers: Array<(v: Value) => Value> = [];
    // sin² 30 and sin⁻¹ 0.5, written as in a textbook.
    for (;;) {
      if (this.is("⁻¹") && name in INVERSE && !powers.length) {
        this.take();
        name = INVERSE[name];
      } else if (this.is("²", "³")) powers.push(POSTFIX[this.take() as string]);
      else if (this.is("^")) {
        this.take();
        const by = this.span(this.raised, () => this.exponent());
        powers.push((v) => op.power(v, by));
      } else break;
    }
    const from = this.at;
    const arg = this.is("(") ? this.bracket() : this.argument();
    const used = this.tokens.slice(from, this.at);
    if (TRIG.has(name)) {
      const pi = used.includes("π");
      if (this.mode === "rad" && !pi && Number.isInteger(arg.n) && Math.abs(arg.n) >= 10) this.hints.add("looks-like-degrees");
      if (this.mode === "deg" && pi) this.hints.add("looks-like-radians");
    }
    if (used[0] !== "(" && this.is("×", "÷")) this.hints.add("function-stops-early");
    return powers.reduce((v, raise) => raise(v), FUNCTIONS[name](arg, this.mode));
  }

  /** What a function takes when it has no brackets: numbers, π and roots side by side, up to the next sign or function. */
  argument(): Value {
    if (this.is("−")) {
      this.take();
      return op.negate(this.argument());
    }
    let v = this.raisedValue();
    while (this.starts() && !this.is("(") && !(typeof this.next === "string" && this.next in FUNCTIONS)) v = op.times(v, this.raisedValue());
    return v;
  }
}

/** A rule's value at x (and y): no exact values and no drawing marks, so a whole curve is quick. NaN where it has none. */
export function valueAt(tokens: Token[], mode: AngleMode, x: number, y = NaN): number {
  try {
    return new Reader(tokens, mode, { n: x, x: null }, { n: y, x: null }).whole().n;
  } catch (error) {
    if (error instanceof CalcError) return NaN;
    throw error;
  }
}

export function read(tokens: Token[], mode: AngleMode, x: Value | null = null, y: Value | null = null): Reading {
  const reader = new Reader(tokens, mode, x, y);
  const marks = { raised: reader.raised, rooted: reader.rooted, implied: reader.implied };
  try {
    const value = reader.whole();
    const first = tokens[0];
    const inverse = typeof first === "string" && (Object.values(INVERSE).includes(first) || (first in INVERSE && tokens[1] === "⁻¹"));
    const alone = inverse && new Reader(tokens, mode, x, y).lengthOfFirst() === tokens.length;
    return { ...marks, answer: { value, hints: [...reader.hints], angle: mode === "deg" && alone }, error: null };
  } catch (error) {
    if (error instanceof CalcError) return { ...marks, answer: null, error };
    throw error;
  }
}
