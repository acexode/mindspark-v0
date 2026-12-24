import { barName, barsAhead, contextOf, followsClosing, isCall, type Context } from "./latex-context";
import { fraction, grouped, isBase, matrix, power, subscript, tidy } from "./latex-phrases";
import { TokenStream } from "./latex-stream";
import { tokenize, type Token } from "./latex-tokens";
import { ACCENTS, BIG_OPERATORS, CHARS, GREEK, NUMBER_SETS, SILENT, STYLE_COMMANDS, SYMBOLS, TEXT_COMMANDS } from "./latex-words";

/**
 * Turns the LaTeX our lessons store (KaTeX source, between `$…$`) into words a speech engine or a screen reader says
 * the way a teacher would: `x^2` → "x squared", `\frac{a}{b}` → "a over b".
 * Pure: a string in, a string out. Anything it does not recognise is read by name, never dropped silently.
 */
export function latexToSpeech(latex: string): string {
  return tidy(new Reader(tokenize(latex), contextOf(latex)).sequence());
}

interface Bracket {
  /** f(x) is "f of x"; (x) is "open bracket x close bracket". */
  call: boolean;
  /** P(A|B): the line is "given". */
  chance: boolean;
}

class Reader extends TokenStream {
  private brackets: Bracket[] = [];
  /** How deep in brackets each open |…| started, so the line that ends it is known. */
  private bars: { level: number; close: string }[] = [];
  private setDepth = 0;
  private inLimit = false;
  constructor(tokens: Token[], private readonly context: Context) {
    super(tokens);
  }

  protected item(before: string[]): string[] {
    const token = this.tokens[this.pos++]!;
    switch (token.kind) {
      case "open": {
        const words = this.sequence();
        this.pos++;
        return words;
      }
      case "close":
        return [];
      case "num":
        return [token.value];
      case "text":
        return token.value === "₦" ? this.naira() : [token.value];
      case "bar":
        return this.bar(before, token.side);
      case "cmd":
        return this.command(token.name, before);
      case "char":
        return this.character(token.value, before);
    }
  }

  private naira(): string[] {
    const amount = this.tokens[this.pos];
    if (amount?.kind !== "num") return ["naira"];
    this.pos++;
    return [amount.value, "naira"];
  }

  private character(value: string, before: string[]): string[] {
    const last = before[before.length - 1];
    if (value === "^") return this.raised(last);
    if (value === "_") return subscript(this.argument());
    if (value === "(" || value === "[") return this.openBracket(value, last);
    if (value === ")" || value === "]") return this.closeBracket(value);
    if (value === ":") return this.colon(last);
    if (value === "₦") return this.naira();
    const next = this.tokens[this.pos];
    // A unit after a slash: m³/s is "m cubed per s".
    if (value === "/" && next?.kind === "text") return ["per"];
    if (value === "." && /[a-z]$/i.test(last ?? "") && (next?.kind === "text" || (next?.kind === "char" && /[a-z]/i.test(next.value)))) return ["dot"];
    return [CHARS[value] ?? value];
  }

  private raised(base: string | undefined): string[] {
    const markAt = this.pos - 1;
    const high = this.argument();
    const more = this.pos < this.tokens.length;
    if (isBase(base) || followsClosing(this.tokens, markAt) || !more || high.join(" ") === "composed with") return power(high, base, this.context.sets);
    // Nothing before it: ⁵C₂ is "5 C 2", and ²³⁸₉₂U is an isotope.
    const low = this.script("_");
    return low ? ["mass number", ...high, ", atomic number", ...low, ","] : high;
  }

  private openBracket(value: string, last: string | undefined): string[] {
    this.level++;
    const named = /^(determinant|degree) of$/.test(last ?? "");
    const call = value === "(" && (named || last === "inverse" || isCall(this.tokens, this.pos, last ?? ""));
    this.brackets.push({ call, chance: call && last === "P" });
    return call ? [named ? "" : "of"] : ["open bracket"];
  }

  private closeBracket(value: string): string[] {
    this.level--;
    if (this.brackets.pop()?.call) return [","];
    if (value === "]" && this.nextIs("_")) {
      const at = this.pos;
      const { low, high } = this.limits();
      // [F(x)] from 0 to 2, at the end of an integral.
      if (low && high) return ["close bracket", "from", ...low, "to", ...high, ","];
      this.pos = at;
    }
    return ["close bracket"];
  }

  private colon(last: string | undefined): string[] {
    if (this.nextIs("=")) {
      this.pos++;
      return ["becomes"];
    }
    if (this.setDepth > 0) return ["such that"];
    const next = this.tokens[this.pos];
    const isTerm = /^(\d[\d.,]*|[a-ei-z]|squared|cubed)$/.test(last ?? "") && (next?.kind === "num" || (next?.kind === "char" && /[a-z]/.test(next.value)) || next?.kind === "cmd");
    const isLine = /^[A-Z]$/.test(last ?? "") && next?.kind === "char" && /[A-Z]/.test(next.value);
    return isTerm || isLine ? ["to"] : [","];
  }

  /** |x| is an absolute value, |A| may be a set or a determinant, and a lone line is "given" or "such that". */
  private bar(before: string[], side?: "open" | "close"): string[] {
    const open = this.bars[this.bars.length - 1];
    if (side === "close" || (side !== "open" && (open?.level === this.level || this.nextIs("_")))) {
      this.bars.pop();
      if (this.nextIs("_")) {
        const { low, high } = this.limits();
        return low && high ? [open?.close ?? "", ", from", ...low, "to", ...high, ","] : [open?.close ?? "", ", at", ...(low ?? []), ","];
      }
      return [open?.close ?? "", ","];
    }
    // An odd one out, with something before it, divides: P(A|B), {x | x > 2}.
    const isOdd = barsAhead(this.tokens, this.pos) % 2 === 0;
    if (side !== "open" && isOdd && (isBase(before[before.length - 1]) || this.brackets.some((b) => b.chance))) return this.divider();
    const [name, close] = barName(this.tokens, this.pos, this.context.sets);
    this.bars.push({ level: this.level, close });
    return [name];
  }

  private divider(): string[] {
    if (this.setDepth > 0) return ["such that"];
    if (this.brackets.some((b) => b.chance)) return ["given"];
    if (this.context.grammar) return ["or"];
    return ["divides"];
  }

  private command(name: string, before: string[]): string[] {
    const last = before[before.length - 1] ?? "";
    if (SILENT.has(name)) return [];
    if (/^[dtc]?frac$/.test(name)) {
      // A whole number straight before a fraction is a mixed number: 1\frac{5}{12} → "1 and 5 over 12".
      const mixed = /^\d+$/.test(last) && this.tokens[this.pos - 2]?.kind === "num" ? ["and"] : [];
      const [top, bottom] = [this.argument(), this.argument()];
      return [...(/^\d/.test(top[0] ?? "") ? mixed : []), ...fraction(top, bottom)];
    }
    if (/^[dt]?binom$/.test(name)) return [...this.argument(), "choose", ...this.argument()];
    if (name === "sqrt") {
      const index = this.optionalArgument().join(" ");
      return [index === "" ? "the square root of" : index === "3" ? "the cube root of" : `the ${index}th root of`, ...grouped(this.argument())];
    }
    if (name === "mathbb") {
      const set = this.argument().join(" ");
      return [NUMBER_SETS[set] ?? set];
    }
    if (TEXT_COMMANDS.has(name) || STYLE_COMMANDS.has(name)) return this.argument();
    if (ACCENTS[name]) return ACCENTS[name] === "vector" ? ["vector", ...this.argument()] : [...this.argument(), ACCENTS[name]!];
    if (name.startsWith("begin:")) return this.block(name.slice(6));
    if (name.startsWith("end:")) return [","];
    if (BIG_OPERATORS[name]) return this.bigOperator(BIG_OPERATORS[name]!);
    if (name === "{") return this.openSet();
    if (name === "}") {
      this.setDepth = Math.max(0, this.setDepth - 1);
      return [","];
    }
    if (name === "mid") return this.tokens.filter((t) => t.kind === "cmd" && t.name === "mid").length > 1 && !this.context.grammar ? [","] : this.divider();
    if (name === "to" || name === "rightarrow") return this.arrow(name, last);
    if (name === "xrightarrow") {
      const [below, above] = [this.optionalArgument(), this.argument()];
      return ["gives", ", with", ...above, ...(below.length ? ["and", ...below] : []), ","];
    }
    if (name === "not") {
      const next = this.argument().join(" ");
      return [next.startsWith("is ") ? next.replace("is ", "is not ") : `not ${next}`];
    }
    if (name === "phantom" || name === "label" || name === "tag") {
      this.argument();
      return [];
    }
    return this.named(name, last);
  }

  private named(name: string, last: string): string[] {
    if (name === "lim") {
      this.inLimit = true;
      const under = this.script("_");
      this.inLimit = false;
      return under ? ["the limit as", ...under, "of"] : ["the limit of"];
    }
    if (name === "log") {
      const base = this.script("_");
      return base ? ["log base", ...base, "of"] : ["log"];
    }
    if (/^(sin|cos|tan|sec|csc|cot)$/.test(name)) {
      const exponent = this.script("^");
      if (exponent?.join(" ") === "minus 1") return ["inverse", SYMBOLS[name]!];
      return exponent ? [SYMBOLS[name]!, ...power(exponent)] : [SYMBOLS[name]!];
    }
    // After a number these are units: 4.7 Ω, 4.7 kΩ, 5 μF.
    if (name === "Omega" && /^\d[\d.,]*$|^[kM]$/.test(last)) return ["ohms"];
    if (name === "mu" && /^\d/.test(last) && this.tokens[this.pos]?.kind === "text") return ["micro"];
    if (SYMBOLS[name]) return [SYMBOLS[name]!];
    if (GREEK.includes(name.toLowerCase())) return [name.toLowerCase().replace(/^var/, "")];
    return [name];
  }

  private openSet(): string[] {
    const next = this.tokens[this.pos];
    if (next?.kind === "cmd" && next.name.startsWith("begin:")) return [];
    if (next?.kind === "cmd" && next.name === "}") {
      this.pos++;
      return ["the empty set"];
    }
    this.setDepth++;
    return ["the set"];
  }

  private arrow(name: string, last: string): string[] {
    const next = this.tokens[this.pos];
    const toLimit = next?.kind === "cmd" && next.name === "infty";
    if (this.inLimit || toLimit || (/^[a-z]$/.test(last) && next?.kind === "num")) return ["tends to"];
    if (this.context.logic) return ["implies"];
    if (name === "rightarrow" || this.context.grammar) return ["gives"];
    return [this.context.chemistry && next?.kind !== "char" && next?.kind !== "num" ? "gives" : "to"];
  }

  /** An environment. Grids of numbers are read as a matrix; lines of working are read one after another. */
  private block(kind: string): string[] {
    const isEnd = (t: Token) => t.kind === "cmd" && t.name.startsWith("end:");
    const isBreak = (t: Token) => isEnd(t) || (t.kind === "char" && (t.value === "&" || t.value === ";"));
    const rows: string[][][] = [[]];
    while (this.pos < this.tokens.length) {
      const cell = this.sequence(isBreak);
      const token = this.tokens[this.pos++];
      if (cell.length) rows[rows.length - 1]!.push(cell);
      if (!token || token.kind === "close" || isEnd(token)) break;
      if (token.kind === "char" && token.value === ";") rows.push([]);
    }
    const filled = rows.filter((row) => row.length > 0);
    if (filled.length === 0) return [];
    const isGrid = /matrix$/.test(kind) || (kind === "array" && filled.length > 1 && filled.every((r) => r.length > 1 && !r.flat().includes("equals")));
    if (isGrid) return matrix(filled, /^[vV]matrix$/.test(kind));
    const joint = /^(cases|array)$/.test(kind) ? [","] : [];
    return filled.flatMap((row) => [...row.flatMap((cell) => [...cell, ...joint]), ","]);
  }

  private bigOperator(label: string): string[] {
    const { low, high } = this.limits();
    return [label, ...(low ? [low.length > 1 && !low.includes("equals") && !high ? "over" : "from", ...low] : []), ...(high ? ["to", ...high] : []), "of"];
  }
}
