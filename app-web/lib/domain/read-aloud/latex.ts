/**
 * Turns the LaTeX our lessons store (KaTeX source, between `$…$`) into words a speech engine reads
 * the way a teacher would: `x^2` → "x squared", `\frac{a}{b}` → "a over b".
 * Pure: a string in, a string out. Anything it does not recognise is read by name, never dropped silently.
 */

const SYMBOLS: Record<string, string> = {
  times: "times", cdot: "times", ast: "times", div: "divided by", pm: "plus or minus", mp: "minus or plus",
  leq: "is less than or equal to", le: "is less than or equal to", leqslant: "is less than or equal to",
  geq: "is greater than or equal to", ge: "is greater than or equal to", geqslant: "is greater than or equal to",
  neq: "is not equal to", ne: "is not equal to", approx: "is approximately", equiv: "is equivalent to",
  sim: "is similar to", cong: "is congruent to", propto: "is proportional to", ll: "is much less than", gg: "is much greater than",
  to: "tends to", rightarrow: "gives", longrightarrow: "gives", leftarrow: "comes from", rightleftharpoons: "is in equilibrium with",
  Rightarrow: "implies", implies: "implies", Leftarrow: "is implied by", Leftrightarrow: "if and only if", iff: "if and only if",
  leftrightarrow: "is equivalent to", mapsto: "maps to",
  infty: "infinity", partial: "partial", nabla: "del", degree: "degrees", angle: "angle", triangle: "triangle",
  perp: "is perpendicular to", parallel: "is parallel to", therefore: "therefore", because: "because",
  ldots: "and so on", cdots: "and so on", dots: "and so on", vdots: "and so on",
  cap: "intersection", cup: "union", in: "is in", notin: "is not in", subset: "is a subset of", subseteq: "is a subset of",
  supset: "contains", emptyset: "the empty set", varnothing: "the empty set", setminus: "minus",
  forall: "for all", exists: "there exists", land: "and", wedge: "and", lor: "or", vee: "or", neg: "not", lnot: "not",
  oplus: "x or", mod: "mod", bmod: "mod", pmod: "mod", circ: "composed with", prime: "prime", "%": "percent",
  sin: "sine", cos: "cos", tan: "tan", sec: "sec", csc: "cosec", cot: "cot", arcsin: "arc sine", arccos: "arc cos", arctan: "arc tan",
  sinh: "hyperbolic sine", cosh: "hyperbolic cos", tanh: "hyperbolic tan", log: "log", ln: "natural log", exp: "exp", det: "determinant", max: "max", min: "min",
  gcd: "g c d", lcm: "l c m",
};

const GREEK = [
  "alpha", "beta", "gamma", "delta", "epsilon", "varepsilon", "zeta", "eta", "theta", "vartheta", "iota", "kappa", "lambda",
  "mu", "nu", "xi", "pi", "rho", "sigma", "tau", "upsilon", "phi", "varphi", "chi", "psi", "omega",
];

/** Spacing and sizing commands: read as nothing. */
const SILENT = new Set([
  "left", "right", "big", "Big", "bigg", "Bigg", "displaystyle", "textstyle", "quad", "qquad", ",", ";", "!", ":", " ",
  "limits", "nolimits", "middle", "hline", "newline",
]);

/** Commands whose one argument is read as it is written. */
const TEXT_COMMANDS = new Set(["text", "textrm", "textbf", "textit", "mathrm", "mathit", "operatorname", "mbox"]);
const STYLE_COMMANDS = new Set(["mathbf", "boldsymbol", "bm", "mathsf", "mathcal", "mathbb"]);
const NUMBER_SETS: Record<string, string> = { R: "the real numbers", N: "the natural numbers", Z: "the integers", Q: "the rationals", C: "the complex numbers" };
const ACCENTS: Record<string, string> = { bar: "bar", overline: "bar", hat: "hat", tilde: "tilde", dot: "dot", ddot: "double dot", vec: "vector", overrightarrow: "vector" };

const CHARS: Record<string, string> = {
  "+": "plus", "-": "minus", "=": "equals", "<": "is less than", ">": "is greater than", "/": "over", "!": "factorial",
  "'": "prime", "%": "percent", ",": ",", "&": ",", "|": ",", ":": "ratio", ";": ",", ".": ",",
};

type Token = { kind: "cmd"; name: string } | { kind: "text"; value: string } | { kind: "char"; value: string } | { kind: "num"; value: string } | { kind: "open" } | { kind: "close" };

function tokenize(latex: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < latex.length) {
    const ch = latex[i];
    if (ch === "\\") {
      const word = /^[a-zA-Z]+/.exec(latex.slice(i + 1));
      if (word && TEXT_COMMANDS.has(word[0]) && latex[i + word[0].length + 1] === "{") {
        // Text keeps its own spacing ("kJ mol"), so it is taken whole rather than tokenised.
        const start = i + word[0].length + 2;
        let depth = 0;
        let end = start;
        for (; end < latex.length; end++) {
          if (latex[end] === "{") depth++;
          else if (latex[end] === "}" && depth-- === 0) break;
        }
        tokens.push({ kind: "text", value: latex.slice(start, end).replace(/\\[,;: ]/g, " ").replace(/\s+/g, " ").trim() });
        i = end + 1;
      } else if (word) {
        tokens.push({ kind: "cmd", name: word[0] });
        i += word[0].length + 1;
      } else {
        const next = latex[i + 1] ?? "";
        // `\\` is a line break in an aligned block; `\{` and `\%` are escaped characters.
        tokens.push(next === "\\" ? { kind: "char", value: ";" } : SILENT.has(next) ? { kind: "cmd", name: next } : { kind: "char", value: next });
        i += 2;
      }
    } else if (ch === "{") {
      tokens.push({ kind: "open" });
      i++;
    } else if (ch === "}") {
      tokens.push({ kind: "close" });
      i++;
    } else if (/\s/.test(ch) || ch === "~") {
      i++;
    } else {
      const num = /^\d+(?:\.\d+)?/.exec(latex.slice(i));
      if (num) {
        tokens.push({ kind: "num", value: num[0] });
        i += num[0].length;
      } else {
        tokens.push({ kind: "char", value: ch });
        i++;
      }
    }
  }
  return tokens;
}

class Reader {
  private pos = 0;
  /** Each open bracket remembers whether it was a function call (`f(x)` → "f of x"). */
  private brackets: boolean[] = [];
  constructor(private readonly tokens: Token[]) {}

  /** Reads until the end of input or an unmatched `}`. */
  sequence(): string[] {
    const words: string[] = [];
    while (this.pos < this.tokens.length && this.tokens[this.pos].kind !== "close") {
      words.push(...this.item(words));
    }
    return words;
  }

  /** One argument: a `{…}` group or a single token. */
  argument(): string[] {
    const token = this.tokens[this.pos];
    if (!token) return [];
    if (token.kind === "open") {
      this.pos++;
      const words = this.sequence();
      this.pos++; // the closing brace
      return words;
    }
    return this.item([]);
  }

  /** The raw characters of a `{…}` group, for `\text{…}` and `\begin{…}`. */
  rawArgument(): string {
    if (this.tokens[this.pos]?.kind !== "open") return "";
    this.pos++;
    let depth = 0;
    let out = "";
    while (this.pos < this.tokens.length) {
      const t = this.tokens[this.pos++];
      if (t.kind === "close" && depth === 0) break;
      if (t.kind === "open") depth++;
      else if (t.kind === "close") depth--;
      else out += t.kind === "cmd" ? (SILENT.has(t.name) ? " " : t.name) : t.value;
    }
    return out.replace(/\s+/g, " ").trim();
  }

  private optionalArgument(): string[] | null {
    const t = this.tokens[this.pos];
    if (t?.kind !== "char" || t.value !== "[") return null;
    this.pos++;
    const words: string[] = [];
    while (this.pos < this.tokens.length) {
      const next = this.tokens[this.pos];
      if (next.kind === "char" && next.value === "]") {
        this.pos++;
        break;
      }
      words.push(...this.item(words));
    }
    return words;
  }

  private peekScript(mark: "^" | "_"): string[] | null {
    const t = this.tokens[this.pos];
    if (t?.kind !== "char" || t.value !== mark) return null;
    this.pos++;
    return this.argument();
  }

  private item(before: string[]): string[] {
    const token = this.tokens[this.pos++];
    switch (token.kind) {
      case "open": {
        const words = this.sequence();
        this.pos++;
        return words;
      }
      case "close":
        return [];
      case "num":
      case "text":
        return [token.value];
      case "cmd":
        return this.command(token.name, before);
      case "char":
        return this.character(token.value, before);
    }
  }

  private character(value: string, before: string[]): string[] {
    if (value === "^") return power(this.argument());
    if (value === "_") return subscript(this.argument());
    if (value === "(" || value === "[") {
      const previous = before[before.length - 1] ?? "";
      const isCall = /^[fghFGHPQ]$/.test(previous);
      this.brackets.push(isCall);
      return [isCall ? "of" : "open bracket"];
    }
    if (value === ")" || value === "]") {
      const wasCall = this.brackets.pop();
      return wasCall ? [","] : ["close bracket"];
    }
    if (/[a-zA-Z]/.test(value)) return [value];
    return CHARS[value] ? [CHARS[value]] : [value];
  }

  private command(name: string, before: string[]): string[] {
    if (SILENT.has(name)) return [];
    if (name === "frac" || name === "dfrac" || name === "tfrac" || name === "cfrac") {
      // A whole number straight before a fraction is a mixed number: 1\frac{5}{12} → "1 and 5 over 12".
      const mixed = /^\d+$/.test(before[before.length - 1] ?? "") ? ["and"] : [];
      return [...mixed, ...fraction(this.argument(), this.argument())];
    }
    if (name === "binom") return [...this.argument(), "choose", ...this.argument()];
    if (name === "sqrt") {
      const index = this.optionalArgument();
      const root = index ? (index.join(" ") === "3" ? "the cube root of" : `the ${index.join(" ")}th root of`) : "the square root of";
      return [root, ...grouped(this.argument())];
    }
    if (TEXT_COMMANDS.has(name)) return this.argument();
    if (name === "mathbb") {
      const set = this.rawArgument();
      return [NUMBER_SETS[set] ?? set];
    }
    if (STYLE_COMMANDS.has(name)) return this.argument();
    if (ACCENTS[name]) {
      const base = this.argument();
      return name === "vec" || name === "overrightarrow" ? ["vector", ...base] : [...base, ACCENTS[name]];
    }
    if (name === "begin") {
      this.rawArgument();
      return [];
    }
    if (name === "end") {
      this.rawArgument();
      return [","];
    }
    if (name === "sum" || name === "prod" || name === "int" || name === "oint") return this.bigOperator(name);
    if (name === "lim") {
      const under = this.peekScript("_");
      return under ? ["the limit as", ...under, "of"] : ["the limit of"];
    }
    if (name === "log") {
      const base = this.peekScript("_");
      return base ? ["log base", ...base, "of"] : ["log"];
    }
    if (/^(sin|cos|tan|sec|csc|cot)$/.test(name)) {
      const exponent = this.peekScript("^");
      if (exponent && exponent.join(" ") === "minus 1") return ["inverse", SYMBOLS[name]];
      return exponent ? [SYMBOLS[name], ...power(exponent)] : [SYMBOLS[name]];
    }
    if (SYMBOLS[name]) return [SYMBOLS[name]];
    if (GREEK.includes(name)) return [name.replace(/^var/, "")];
    if (GREEK.includes(name.toLowerCase())) return [name.toLowerCase()];
    return [name];
  }

  private bigOperator(name: string): string[] {
    const label = { sum: "the sum", prod: "the product", int: "the integral", oint: "the contour integral" }[name] ?? name;
    let from: string[] | null = null;
    let to: string[] | null = null;
    for (let i = 0; i < 2; i++) {
      from ??= this.peekScript("_");
      to ??= this.peekScript("^");
    }
    const words = [label];
    if (from) words.push("from", ...from);
    if (to) words.push("to", ...to);
    words.push("of");
    return words;
  }
}

/** Short things need no "all over" or pause: a number, a letter, a word. */
function isSimple(words: string[]): boolean {
  return words.length <= 1;
}

function grouped(words: string[]): string[] {
  return isSimple(words) ? words : [...words, ","];
}

function fraction(top: string[], bottom: string[]): string[] {
  if (isSimple(top) && isSimple(bottom)) return [...top, "over", ...bottom];
  if (isSimple(top)) return [...top, "over", ...bottom, ","];
  return [...top, ", all over", ...bottom, ","];
}

function power(exponent: string[]): string[] {
  const text = exponent.join(" ");
  if (text === "2") return ["squared"];
  if (text === "3") return ["cubed"];
  if (text === "composed with" || text === "degree" || text === "degrees") return ["degrees"];
  if (text === "prime") return ["prime"];
  if (text === "T") return ["transpose"];
  // An ion's charge: Na^+ → "Na plus", SO_4^{2-} → "2 minus".
  if (/^(\d+ )?(plus|minus)$/.test(text)) return exponent;
  return ["to the power", ...grouped(exponent)];
}

function subscript(sub: string[]): string[] {
  return isSimple(sub) ? sub : ["sub", ...sub, ","];
}

/** Joins words into a sentence a speech engine reads cleanly. */
function tidy(words: string[]): string {
  return words
    .filter((w) => w.length > 0)
    .join(" ")
    .replace(/\s+,/g, ",")
    .replace(/,(\s*,)+/g, ",")
    .replace(/^[,\s]+|[,\s]+$/g, "")
    .replace(/\s+/g, " ");
}

export function latexToSpeech(latex: string): string {
  return tidy(new Reader(tokenize(latex)).sequence());
}
