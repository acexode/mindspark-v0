import { isWord, plainText, SILENT, TEXT_COMMANDS } from "./latex-words";

export type Token =
  | { kind: "cmd"; name: string }
  | { kind: "text"; value: string }
  | { kind: "char"; value: string }
  | { kind: "num"; value: string }
  /** An upright line: |x|, P(A|B). `side` is set when the source says which end it is (\left|, \rvert). */
  | { kind: "bar"; side?: "open" | "close" }
  | { kind: "open" }
  | { kind: "close" };

/** 1,000,000 and 1{,}000 are one number, and so are .5 and 192.168.1.45; a list "1, 2, 3" is not. */
const NUMBER = /^(?:\d+(?:\.\d+){2,}|\d{1,3}(?:(?:,|\{,\}|\\,)\d{3})+(?!\d)(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+)/;

export function tokenize(latex: string, upright = false): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < latex.length) {
    const rest = latex.slice(i);
    const ch = latex[i];
    if (ch === "\\") i += command(rest, tokens);
    else if (ch === "{" || ch === "}") {
      tokens.push({ kind: ch === "{" ? "open" : "close" });
      i++;
    } else if (/\s/.test(ch) || ch === "~") i++;
    else if (ch === "|") {
      tokens.push({ kind: "bar" });
      i += rest.startsWith("||") ? 2 : 1;
    } else if (NUMBER.test(rest)) {
      const raw = NUMBER.exec(rest)![0];
      // Without braces a power, an index or a fraction takes one digit only: x^23 is x squared, then 3.
      const written = takesOneDigit(tokens) ? raw[0]! : raw;
      tokens.push({ kind: "num", value: written.replace(/\{,\}|\\,/g, ",").replace(/^\./, "0.") });
      i += written.length;
    } else if (/[A-Za-z]/.test(ch)) {
      const run = /^[A-Za-z]+/.exec(rest)![0];
      const taken = letters(run, tokens, upright);
      i += taken;
    } else {
      tokens.push({ kind: "char", value: ch });
      i++;
    }
  }
  return tokens;
}

function takesOneDigit(tokens: Token[]): boolean {
  const last = tokens[tokens.length - 1];
  if (last?.kind === "char") return last.value === "^" || last.value === "_";
  if (last?.kind === "cmd") return /^[dtc]?frac$|^binom$|^sqrt$/.test(last.name);
  // The second argument of \frac12.
  const before = tokens[tokens.length - 2];
  return last?.kind === "num" && before?.kind === "cmd" && /^[dtc]?frac$|^binom$/.test(before.name);
}

/** Pushes the letters at the start of a run and returns how many were used. */
function letters(run: string, tokens: Token[], upright: boolean): number {
  const [last, before] = [tokens[tokens.length - 1], tokens[tokens.length - 2]];
  const isLabel = last?.kind === "open" && before?.kind === "char" && before.value === "_";
  if (isWord(run, isLabel) || (upright && /^[a-z]{2,}$/.test(run))) {
    tokens.push({ kind: "text", value: run });
    return run.length;
  }
  // Upright letters are chemical symbols: NaCl is Na, Cl.
  const symbol = upright ? /^[A-Z][a-z]?/.exec(run)?.[0] : undefined;
  if (symbol && symbol.length > 1) {
    tokens.push({ kind: "text", value: symbol });
    return symbol.length;
  }
  tokens.push({ kind: "char", value: run[0]! });
  return 1;
}

/** Reads the command at the start of `source` and returns its length. */
function command(source: string, tokens: Token[]): number {
  const name = /^[a-zA-Z]+/.exec(source.slice(1))?.[0];
  if (!name) {
    const next = source[1] ?? "";
    if (next === "|") tokens.push({ kind: "bar" });
    else if (next === "{" || next === "}") tokens.push({ kind: "cmd", name: next });
    // `\\` is a line break in an aligned block; `\%` is an escaped character.
    else tokens.push(next === "\\" ? { kind: "char", value: ";" } : SILENT.has(next) ? { kind: "cmd", name: next } : { kind: "char", value: next });
    return 2;
  }
  const end = name.length + 1;
  const fence = /^(left|right)\s*(\\\||\||\.)/.exec(source.slice(1));
  if (fence) {
    if (fence[2] !== ".") tokens.push({ kind: "bar", side: fence[1] === "left" ? "open" : "close" });
    return fence[0].length + 1;
  }
  if (/^[lr]?[vV]ert$/.test(name)) {
    tokens.push({ kind: "bar", side: name[0] === "l" ? "open" : name[0] === "r" ? "close" : undefined });
    return end;
  }
  if (TEXT_COMMANDS.has(name) && source[end] === "{") {
    const close = closingBrace(source, end + 1);
    const inside = source.slice(end + 1, close);
    // Text keeps its own spacing ("kJ mol"), so it is taken whole; upright maths (\mathrm{H_2O}) is read piece by piece.
    if (/^(math|operator)/.test(name) && /[_^]|\\[a-zA-Z]/.test(inside)) tokens.push({ kind: "open" }, ...tokenize(inside, true), { kind: "close" });
    else tokens.push({ kind: "text", value: plainText(inside) });
    return close + 1;
  }
  if (name === "begin" || name === "end") {
    const env = /^\s*\{([a-zA-Z]*)\*?\}(?:\s*\{[lcr|\s]*\})?/.exec(source.slice(end));
    tokens.push({ kind: "cmd", name: `${name}:${env?.[1] ?? ""}` });
    return end + (env?.[0].length ?? 0);
  }
  tokens.push({ kind: "cmd", name });
  return end;
}

function closingBrace(source: string, start: number): number {
  let depth = 0;
  for (let end = start; end < source.length; end++) {
    if (source[end] === "\\") end++;
    else if (source[end] === "{") depth++;
    else if (source[end] === "}" && depth-- === 0) return end;
  }
  return source.length;
}
