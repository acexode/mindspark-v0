import type { Token } from "./types";

/** A key on the pad. `face` is what is printed on it, `name` what it is called (and what a screen reader says). */
export interface Key {
  face: string;
  name: string;
  types?: Token[];
  does?: "equals" | "back" | "clear" | "answer" | "second";
  kind: "digit" | "fn" | "sign" | "edit" | "equals";
  /** What the key types after 2nd. */
  second?: { face: string; name: string; types: Token[] };
}

const fn = (face: string, name: string, types: Token[], second?: Key["second"]): Key => ({ face, name, types, kind: "fn", second });
const digit = (d: string, name = d): Key => ({ face: d, name, types: [d], kind: "digit" });
const sign = (s: string, name: string): Key => ({ face: s, name, types: [s], kind: "sign" });

/** Five to a row. The number keys are laid out as on the Casio most students here already know. */
export const FUNCTION_KEYS: Key[] = [
  { face: "2nd", name: "Second functions", does: "second", kind: "fn" },
  fn("sin", "sine", ["sin"], { face: "sin⁻¹", name: "inverse sine", types: ["sin⁻¹"] }),
  fn("cos", "cosine", ["cos"], { face: "cos⁻¹", name: "inverse cosine", types: ["cos⁻¹"] }),
  fn("tan", "tangent", ["tan"], { face: "tan⁻¹", name: "inverse tangent", types: ["tan⁻¹"] }),
  fn("π", "pi", ["π"], { face: "e", name: "e", types: ["e"] }),
  fn("x²", "squared", ["²"], { face: "x³", name: "cubed", types: ["³"] }),
  fn("xʸ", "to the power", ["^"], { face: "ʸ√x", name: "y-th root", types: ["root"] }),
  fn("√", "square root", ["√"], { face: "∛", name: "cube root", types: ["∛"] }),
  fn("log", "log to base 10", ["log"], { face: "10ˣ", name: "10 to the power", types: ["ten", "^"] }),
  fn("ln", "natural log", ["ln"], { face: "eˣ", name: "e to the power", types: ["e", "^"] }),
  fn("(", "open bracket", ["("]),
  fn(")", "close bracket", [")"]),
  fn("x⁻¹", "one over", ["⁻¹"], { face: "x!", name: "factorial", types: ["!"] }),
  fn("nCr", "combinations", ["C"], { face: "nPr", name: "permutations", types: ["P"] }),
  fn("%", "per cent", ["%"]),
];
export const NUMBER_KEYS: Key[] = [
  digit("7"), digit("8"), digit("9"),
  { face: "DEL", name: "Delete", does: "back", kind: "edit" },
  { face: "AC", name: "Clear", does: "clear", kind: "edit" },
  digit("4"), digit("5"), digit("6"), sign("×", "times"), sign("÷", "divided by"),
  digit("1"), digit("2"), digit("3"), sign("+", "plus"), sign("−", "minus"),
  digit("0"), digit(".", "point"),
  { face: "×10ˣ", name: "times 10 to the power", types: ["E"], kind: "digit" },
  { face: "Ans", name: "Last answer", does: "answer", kind: "digit" },
  { face: "=", name: "Equals", does: "equals", kind: "equals" },
];

/** What a token looks like on the line. */
const FACES: Record<string, string> = { E: "×10", ten: "10", root: "√", C: "C", P: "P" };
export const faceOf = (t: Token) => (typeof t === "object" ? t.label : (FACES[t] ?? t));

const SPOKEN: Record<string, string> = {
  "+": "plus", "−": "minus", "×": "times", "÷": "divided by", "^": "to the power", root: "root of", "(": "open bracket", ")": "close bracket",
  "²": "squared", "³": "cubed", "⁻¹": "to the power minus 1", "!": "factorial", "%": "per cent", π: "pi", ten: "10", E: "times 10 to the power",
  sin: "sine", cos: "cosine", tan: "tangent", "sin⁻¹": "inverse sine", "cos⁻¹": "inverse cosine", "tan⁻¹": "inverse tangent",
  "√": "the square root of", "∛": "the cube root of", C: "choose", P: "permute", ".": ".",
};
/** The sum in words, for a screen reader. Digits stay together: "12.5", not "1 2 point 5". */
export const inWords = (tokens: Token[]) =>
  tokens
    .map((t) => (typeof t === "object" ? " last answer " : /^[\d.]$/.test(t) ? t : ` ${SPOKEN[t] ?? t} `))
    .join("")
    .replace(/\s+/g, " ")
    .trim();

/** What each key of a keyboard types. */
export const KEYBOARD: Record<string, Token[]> = {
  ...Object.fromEntries([..."0123456789."].map((d) => [d, [d]])),
  ",": ["."], "+": ["+"], "-": ["−"], "*": ["×"], x: ["×"], "/": ["÷"], "^": ["^"], "(": ["("], ")": [")"], "!": ["!"], "%": ["%"],
};
/** Names a student may spell out. The whole word is typed before anything appears. */
const WORDS: Record<string, Token[]> = {
  sin: ["sin"], cos: ["cos"], tan: ["tan"], asin: ["sin⁻¹"], acos: ["cos⁻¹"], atan: ["tan⁻¹"], log: ["log"], ln: ["ln"], sqrt: ["√"], cbrt: ["∛"], pi: ["π"], e: ["e"],
};
/** Adds a letter to what has been spelled so far. `types` is set when that finishes a name. */
export function spell(sofar: string, letter: string): { word: string; types?: Token[] } {
  const starts = (w: string) => Object.keys(WORDS).some((name) => name.startsWith(w));
  const word = starts(sofar + letter) ? sofar + letter : starts(letter) ? letter : "";
  return word in WORDS ? { word: "", types: WORDS[word] } : { word };
}
