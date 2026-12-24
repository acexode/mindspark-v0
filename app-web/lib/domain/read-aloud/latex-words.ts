/** The names of the symbols and commands our formulas use, as a teacher would say them. */

export const SYMBOLS: Record<string, string> = {
  times: "times", cdot: "times", ast: "star", div: "divided by", pm: "plus or minus", mp: "minus or plus",
  leq: "is less than or equal to", le: "is less than or equal to", leqslant: "is less than or equal to",
  geq: "is greater than or equal to", ge: "is greater than or equal to", geqslant: "is greater than or equal to",
  neq: "is not equal to", ne: "is not equal to", approx: "is approximately", equiv: "is equivalent to",
  sim: "is similar to", cong: "is congruent to", propto: "is proportional to", ll: "is much less than", gg: "is much greater than",
  lesssim: "is less than about", gtrsim: "is greater than about",
  prec: "comes before", succ: "comes after", preceq: "comes before or equals", succeq: "comes after or equals",
  longrightarrow: "gives", leftarrow: "comes from", rightleftharpoons: "is in equilibrium with",
  Rightarrow: "implies", Longrightarrow: "implies", implies: "implies", Leftarrow: "is implied by", Leftrightarrow: "if and only if",
  Longleftrightarrow: "if and only if", iff: "if and only if", leftrightarrow: "if and only if", longleftrightarrow: "if and only if",
  mapsto: "maps to", models: "models", vdash: "proves", bowtie: "joined with", uparrow: "up", downarrow: "down",
  infty: "infinity", partial: "partial", nabla: "del", degree: "degrees", angle: "angle", triangle: "triangle", square: "square", ell: "l",
  perp: "is perpendicular to", parallel: "is parallel to", therefore: "therefore", because: "because",
  ldots: "and so on", cdots: "and so on", dots: "and so on", vdots: "and so on", ddots: "and so on",
  cap: "intersection", cup: "union", in: "is in", notin: "is not in", subset: "is a subset of", subseteq: "is a subset of",
  supset: "contains", supseteq: "contains", emptyset: "the empty set", varnothing: "the empty set", setminus: "minus",
  forall: "for all", exists: "there exists", land: "and", wedge: "and", lor: "or", vee: "or", neg: "not", lnot: "not",
  oplus: "x or", mod: "mod", bmod: "mod", pmod: "mod", circ: "composed with", prime: "prime", bullet: "dot", checkmark: "tick",
  sin: "sine", cos: "cos", tan: "tan", sec: "sec", csc: "cosec", cot: "cot", arcsin: "arc sine", arccos: "arc cos", arctan: "arc tan",
  sinh: "hyperbolic sine", cosh: "hyperbolic cos", tanh: "hyperbolic tan", log: "log", ln: "natural log", exp: "exp", det: "determinant of",
  max: "max", min: "min", inf: "inf", arg: "arg", gcd: "g c d", lcm: "l c m", deg: "degree of", Pr: "the probability",
  lfloor: "the floor of", lceil: "the ceiling of", rfloor: ",", rceil: ",", langle: "open angle bracket", rangle: "close angle bracket",
};

export const GREEK = [
  "alpha", "beta", "gamma", "delta", "epsilon", "varepsilon", "zeta", "eta", "theta", "vartheta", "iota", "kappa", "lambda",
  "mu", "nu", "xi", "pi", "rho", "sigma", "tau", "upsilon", "phi", "varphi", "chi", "psi", "omega",
];

/** Spacing and sizing commands: read as nothing. */
export const SILENT = new Set([
  "left", "right", "big", "Big", "bigg", "Bigg", "bigl", "bigr", "Bigl", "Bigr", "displaystyle", "textstyle", "quad", "qquad", ",", ";", "!", ":", " ",
  "limits", "nolimits", "middle", "hline", "newline", "underline", "boxed", "widehat", "widetilde",
]);

/** Commands whose one argument is read as it is written. */
export const TEXT_COMMANDS = new Set(["text", "textrm", "textbf", "textit", "texttt", "textsf", "mathrm", "mathit", "mathtt", "operatorname", "mbox"]);
export const STYLE_COMMANDS = new Set(["mathbf", "boldsymbol", "bm", "mathsf", "mathcal", "mathbb"]);
export const NUMBER_SETS: Record<string, string> = { R: "the real numbers", N: "the natural numbers", Z: "the integers", Q: "the rationals", C: "the complex numbers" };
export const ACCENTS: Record<string, string> = {
  bar: "bar", overline: "bar", hat: "hat", tilde: "tilde", dot: "dot", ddot: "double dot", dddot: "triple dot", vec: "vector", overrightarrow: "vector",
};
export const BIG_OPERATORS: Record<string, string> = {
  sum: "the sum", prod: "the product", int: "the integral", iint: "the double integral", iiint: "the triple integral", oint: "the contour integral",
};

export const CHARS: Record<string, string> = {
  "+": "plus", "-": "minus", "−": "minus", "=": "equals", "<": "is less than", ">": "is greater than", "/": "over", "!": "factorial",
  "'": "prime", "%": "percent", ",": ",", "&": ",", ";": ",", ".": ",", "*": "star", _: " ", "₦": "naira",
  "×": "times", "÷": "divided by", "≤": "is less than or equal to", "≥": "is greater than or equal to", "≈": "is approximately",
  "≠": "is not equal to", "→": "gives", "°": "degrees", π: "pi", "²": "squared", "³": "cubed", "±": "plus or minus",
};

/** Three-letter words that turn up as labels under a symbol: P_{out}, T_{max}. Elsewhere three letters are usually a product. */
const LABELS = new Set("max min net out avg mid end old new low top bot tot sat dry wet air oil gas hot abs rel ref act est obs exp def ult all cap vol eff cal ice sun".split(" "));
const SMALL_WORDS = new Set(["of", "id", "per", "and", "the", "for", "max", "min", "avg"]);

/**
 * Letters typed straight into maths are normally symbols multiplied together ("mgh"), but our lessons also write whole
 * words there ("Sales", "T_{pipeline}"), which must not be spelled out.
 */
export function isWord(run: string, isLabel: boolean): boolean {
  if (!/^[A-Za-z]?[a-z]+$/.test(run)) return false;
  const lower = run.toLowerCase();
  if (SMALL_WORDS.has(lower) || (isLabel && LABELS.has(lower))) return true;
  if (run.length < 4) return false;
  // abcd, ijkl, wxyz: names of things in a row, not words.
  return /[aeiouy]/.test(lower) && !/^([a-e]+|[i-n]+|[p-s]+|[u-z]+|[a-cw-z]+)$/.test(lower);
}

const UNIT = "s|m|mol|min|h|hr|mm|cm|dm|km|kg|g|L|day|year|K|C|N|V|A|rad|unit|person|litre|month";

/** Words inside \text{…}: a slash between units is "per", and stray markup is dropped. */
export function plainText(value: string): string {
  return value
    .replace(/\\[,;: ]|\\newline|~/g, " ")
    .replace(/\\([%_&#${}])/g, "$1")
    .replace(/\$/g, "")
    .replace(/\^\{?2\}?/g, " squared").replace(/\^\{?3\}?/g, " cubed")
    .replace(new RegExp(`([A-Za-z³²])\\s?/\\s?(?=(?:${UNIT})(?![A-Za-z]))`, "g"), "$1 per ")
    .replace(/₦\s?(\d[\d,]*(?:\.\d+)?)/g, "$1 naira")
    .replace(/\s+/g, " ")
    .trim();
}
