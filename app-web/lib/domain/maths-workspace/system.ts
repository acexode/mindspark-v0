import type { LineCheck } from "./check";
import { plainNumber } from "./classify";
import { cleanLatex, parseLatex, type MathJson } from "./engine";
import { evaluate, freeSymbols, sameNumber, type Scope } from "./evaluate";
import { answerLetters } from "./final";
import { readLine, type Equation } from "./line";
import { nameSlip, sameLinear } from "./system-slips";

/**
 * Two linear equations in two unknowns. They have exactly one solution, so a line follows from them exactly when it is
 * true at that solution: every sound step (adding, taking away, substituting, putting a value back) passes, and a step
 * that has gone wrong fails unless it happens to say something true. That is what makes the check safe in both ways.
 */
export interface LinearEquation {
  /** a·first + b·second = c */
  a: number;
  b: number;
  c: number;
}

export interface LinearSystem {
  letters: [string, string];
  equations: Equation[];
  linear: LinearEquation[];
  /** The one solution, by letter. */
  solution: Scope;
}

const tidy = (n: number) => Math.round(n * 1e9) / 1e9 || 0;

/** An equation as a·x + b·y = c, or null when it is not linear in the two letters. */
export function asLinear(equation: Equation, letters: readonly [string, string]): LinearEquation | null {
  const [p, q] = letters;
  const at = (x: number, y: number) => evaluate(equation.lhs, { [p]: x, [q]: y }) - evaluate(equation.rhs, { [p]: x, [q]: y });
  const k = at(0, 0);
  const a = at(1, 0) - k;
  const b = at(0, 1) - k;
  if (![a, b, k].every(Number.isFinite)) return null;
  const straight = [[2.3, -1.7], [-4.1, 3.9], [5.6, 7.2]].every(([x, y]) => sameNumber(at(x!, y!), a * x! + b * y! + k, 1e-8));
  return straight ? { a: tidy(a), b: tidy(b), c: tidy(-k) } : null;
}

/** Reads two linear equations with one solution, or null. */
export function readSystem(start: string): LinearSystem | null {
  const line = readLine(start);
  if (line.kind !== "equations" || line.equations.length !== 2 || /\\pm/.test(start)) return null;
  const found = new Set(line.equations.flatMap((e) => [...freeSymbols(e.lhs), ...freeSymbols(e.rhs)]));
  if (found.size !== 2) return null;
  const letters = [...found].sort() as [string, string];
  const linear = line.equations.map((e) => asLinear(e, letters));
  const [one, two] = linear;
  if (!one || !two) return null;
  const det = one.a * two.b - two.a * one.b;
  if (Math.abs(det) < 1e-9) return null;
  const solution = {
    [letters[0]]: tidy((one.c * two.b - two.c * one.b) / det),
    [letters[1]]: tidy((one.a * two.c - two.a * one.c) / det),
  };
  return { letters, equations: line.equations, linear: [one, two], solution };
}

type Read = { kind: "equations"; equations: Equation[] } | { kind: "unreadable" | "unchecked"; message: string };

const NEED_EQUATION = "Write this line as an equation, with an = sign.";
const TRUSTED = "I can't check this line, so it is taken on trust.";
/** An equation's number, as students write it after the equation: "2x + y = 7 … (1)". */
const LABEL = /\s*(?:\\[lc]?dots|\.{2,}|…)*\s*\(\s*(?:[1-9]|i{1,3}|iv)\s*\)\s*$/;

/** A line's equations; all of them must hold, whichever word joins them. A chain x = 6/2 = 3 is x = 6/2 and 6/2 = 3. */
function readEquations(latex: string): Read {
  if (/\\pm|±/.test(latex)) return { kind: "unchecked", message: TRUSTED };
  const line = readLine(latex);
  if (line.kind === "unreadable") return { kind: "unreadable", message: line.reason };
  if (line.kind === "expression") {
    if (line.parts.length < 2) return { kind: "unreadable", message: NEED_EQUATION };
    return { kind: "equations", equations: line.parts.slice(1).map((rhs, i) => ({ lhs: line.parts[i]!, rhs })) };
  }
  return { kind: "equations", equations: line.equations.flatMap(pairs) };
}

/** (x, y) = (3, 1) is x = 3 and y = 1. */
function pairs(equation: Equation): Equation[] {
  const { lhs, rhs } = equation;
  const isPair = (json: MathJson): json is MathJson[] => Array.isArray(json) && json[0] === "Tuple" && json.length === 3;
  if (!isPair(lhs) || !isPair(rhs)) return [equation];
  return [1, 2].map((i) => ({ lhs: lhs[i]!, rhs: rhs[i]! }));
}

export function holds(equation: Equation, at: Scope): boolean | null {
  const l = evaluate(equation.lhs, at);
  const r = evaluate(equation.rhs, at);
  if (!Number.isFinite(l) || !Number.isFinite(r)) return null;
  return Math.abs(l - r) <= 1e-7 * Math.max(1, Math.abs(l), Math.abs(r));
}

/** How a line stands against the solution; null when some part of it cannot be worked out. */
function verdict(equations: readonly Equation[], at: Scope): boolean | null {
  const each = equations.map((e) => holds(e, at));
  return each.includes(false) ? false : each.includes(null) ? null : true;
}

export function checkSystem(problem: { start: string; find?: readonly string[] }, lines: readonly string[]): { lines: LineCheck[]; answer?: string } {
  const system = readSystem(problem.start);
  if (!system) return { lines: lines.map(() => ({ status: "unchecked", message: TRUSTED })) };
  const wanted = problem.find ?? system.letters;
  const found = new Map<string, string>();
  const known = [...system.linear];
  let before: Equation[] = [];
  const out: LineCheck[] = [];

  for (let i = 0; i < lines.length; i++) {
    let text = lines[i]!;
    let read = readEquations(text);
    let right = read.kind === "equations" ? verdict(read.equations, system.solution) : null;
    // "x − y = 2 (2)": the (2) is the equation's number, not a factor, when the line only makes sense without it.
    const bare = cleanLatex(text).replace(LABEL, "");
    if (right !== true && bare !== cleanLatex(text)) {
      const again = readEquations(bare);
      if (again.kind === "equations") [text, read, right] = [bare, again, verdict(again.equations, system.solution)];
    }
    if (read.kind !== "equations") {
      out.push({ status: read.kind, message: read.message });
      if (read.kind === "unreadable") return { lines: out };
      continue;
    }
    if (right === null) {
      out.push({ status: "unchecked", message: TRUSTED });
      continue;
    }
    if (!right) {
      const bad = read.equations.find((e) => holds(e, system.solution) === false)!;
      const why = nameSlip(read.equations, bad, system, known, before);
      out.push({ status: "wrong", slip: why, message: `Line ${i + 1} doesn't follow from the lines above it. ${why.detail}` });
      return { lines: out };
    }
    if (read.equations.every((e) => freeSymbols(e.lhs).size + freeSymbols(e.rhs).size === 0)) {
      out.push({ status: "ok", aside: true });
      continue;
    }
    const named = answerLetters(text, system.letters);
    for (const [letter, value] of named) found.set(letter, value);
    out.push({ status: "ok", final: named.size > 0 && wanted.every((l) => found.has(l)) });
    before = read.equations;
    for (const e of read.equations) {
      const linear = asLinear(e, system.letters);
      if (linear && !known.some((k) => sameLinear(k, linear))) known.push(linear);
    }
  }
  const answer = wanted.every((l) => found.has(l)) ? wanted.map((l) => `${l} = ${found.get(l)}`).join(",\\; ") : undefined;
  return { lines: out, answer };
}

/** Whether a hint gives a letter's value away. */
export function systemLeaks(text: string, solution: Scope): boolean {
  const plain = text.replace(/\$/g, " ").replace(/−/g, "-");
  return Object.entries(solution).some(([letter, value]) =>
    [...plain.matchAll(new RegExp(String.raw`(?<![a-z0-9])${letter}\s*(?:=|is|equals)\s*(-?\s*(?:\\frac\{\d+\}\{\d+\}|\d+(?:\.\d+)?(?:\s*/\s*\d+)?))(?!\s*[-+*a-z\\(])`, "gi"))].some((m) => {
      const json = parseLatex(m[1]!);
      return json !== null && sameNumber(evaluate(json), value, 1e-6);
    }),
  );
}

/** The next move when nothing is wrong, from what is known so far. Names a method, never the line. */
export function systemHint(start: string, lines: readonly string[]): string {
  const system = readSystem(start);
  if (!system) return "Work with one equation at a time, doing the same to both sides.";
  const [p, q] = system.letters;
  const got = new Set<string>();
  let single = false;
  let rearranged = false;
  for (const line of lines) {
    for (const letter of answerLetters(line, system.letters).keys()) got.add(letter);
    const read = readEquations(line);
    if (read.kind !== "equations") continue;
    for (const e of read.equations) {
      const free = new Set([...freeSymbols(e.lhs), ...freeSymbols(e.rhs)]);
      single = free.size === 1;
      if (free.size === 2 && (e.lhs === p || e.lhs === q)) rearranged = true;
    }
  }
  if (got.size === 1) {
    const known = [...got][0]!;
    return `You have $${known}$. Put its value into one of the two equations and solve for $${known === p ? q : p}$.`;
  }
  if (single) return "This line has only one letter in it, so solve it like any other equation.";
  if (rearranged) return "Put what you have for that letter into the other equation, in brackets, so that only one letter is left.";
  const [one, two] = system.linear as [LinearEquation, LinearEquation];
  for (const [letter, x, y] of [[p, one.a, two.a], [q, one.b, two.b]] as const) {
    if (sameNumber(x, -y)) return `The $${letter}$ terms are the same size with opposite signs. Add the two equations and $${letter}$ goes.`;
    if (sameNumber(x, y)) return `The $${letter}$ terms are the same. Take one equation from the other and $${letter}$ goes.`;
  }
  for (const [letter, x, y] of [[p, one.a, two.a], [q, one.b, two.b]] as const) {
    if (Math.abs(x) === 1 || Math.abs(y) === 1) {
      return `Get $${letter}$ on its own in the ${Math.abs(x) === 1 ? "first" : "second"} equation, then put that into the other one. Or multiply an equation so that the $${letter}$ terms match.`;
    }
  }
  return `Make the $${q}$ terms the same size: multiply the first equation by $${plainNumber(Math.abs(two.b))}$ and the second by $${plainNumber(Math.abs(one.b))}$, every term on both sides.`;
}
