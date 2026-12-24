import { cleanLatex, containsHead, parseLatex, type MathJson } from "@/lib/domain/maths-workspace/engine";
import { evaluate, freeSymbols } from "@/lib/domain/maths-workspace/evaluate";
import { usesTrig, type ReadCurve } from "./curve";
import { flip, relate, type Op } from "./relation";

/**
 * Reading what a student types for a graph. Runs on the server (the Compute Engine is large); the browser gets the
 * tree. Anything we cannot plot gets a plain reason, never a guess.
 */
export type CurveReading = { ok: true; curve: ReadCurve } | { ok: false; message: string };

const UNREADABLE = "That can't be read as a graph. Try something like y = x² − 3x + 2.";
const PROBES = [-3.3, -1.7, -0.6, 0.4, 1.3, 2.9, 5.2, 47];

/** The sign between the two sides, however it was typed. */
const SIGN = /\\(?:leqslant|leq|le|geqslant|geq|ge|lt|gt)(?![a-zA-Z])|<=|>=|[<>≤≥=]/g;
const opOf = (sign: string): Op | undefined => (sign === "=" ? undefined : (`${/^(<|≤|\\l)/.test(sign) ? "<" : ">"}${/^(<|>|\\lt|\\gt)$/.test(sign) ? "" : "="}` as Op));

export function readCurve(latex: string): CurveReading {
  const text = cleanLatex(latex).replace(/^f\s*\(\s*x\s*\)\s*(?=[=<>≤≥\\])/, "y").replace(/\\operatorname\{(sin|cos|tan|log|ln)\}/g, "\\$1 ").replace(/(^|[^\\a-z])(sin|cos|tan|log|ln)(?![a-z])/g, "$1\\$2 ");
  if (/\\neq?(?![a-zA-Z])|≠/.test(text)) return { ok: false, message: "≠ leaves out one line and keeps everything else, so there is nothing to shade. Use <, >, ≤ or ≥." };
  const signs = text.match(SIGN) ?? [];
  const sides = text.split(SIGN);
  if (sides.some((s) => !s.trim())) return { ok: false, message: UNREADABLE };
  if (sides.length > 2) return { ok: false, message: signs.some(opOf) ? "One sign at a time, please: draw 1 < x < 4 as x > 1, then x < 4." : UNREADABLE };
  if (sides.length === 1) return explicit(sides[0]!);
  const [left, right] = sides as [string, string];
  const op = opOf(signs[0]!);
  if (/^\s*y\s*$/.test(left)) return explicit(right, op);
  if (/^\s*y\s*$/.test(right)) return explicit(left, op && flip(op));

  const l = parse(left);
  const r = parse(right);
  if (l === null || r === null) return { ok: false, message: UNREADABLE };
  const letters = new Set([...freeSymbols(l), ...freeSymbols(r)]);
  const strange = strangers(letters);
  if (strange) return strange;
  if (letters.size === 0) return { ok: false, message: UNREADABLE };
  const gap = (x: number, y: number) => evaluate(l, { x, y }) - evaluate(r, { x, y });
  if (PROBES.every((x) => PROBES.every((y) => Number.isNaN(gap(x, y))))) return { ok: false, message: UNREADABLE };
  const graph = relate(gap, op);
  if ("problem" in graph) return { ok: false, message: graph.problem };
  if (graph.k === "up") return { ok: true, curve: { form: "x", at: graph.at, ...(graph.op ? { op: graph.op } : {}) } };
  return { ok: true, curve: { form: "mixed", left: l, right: r, ...(op ? { op } : {}), ...(usesTrig(l) || usesTrig(r) ? { trig: true as const } : {}) } };
}

function parse(side: string): MathJson | null {
  const json = parseLatex(side);
  return json === null || containsHead(json, "Error") ? null : json;
}

function strangers(letters: ReadonlySet<string>): CurveReading | null {
  const other = [...letters].find((s) => s !== "x" && s !== "y");
  return other ? { ok: false, message: `Use x and y only. Give ${other} a number first.` } : null;
}

function explicit(side: string, op?: Op): CurveReading {
  const of = parse(side);
  if (of === null) return { ok: false, message: UNREADABLE };
  const letters = freeSymbols(of);
  const strange = strangers(letters);
  if (strange) return strange;
  if (letters.has("y")) return bothSides(of, op);
  if ([...PROBES, 0, 1].every((x) => Number.isNaN(evaluate(of, { x })))) return { ok: false, message: UNREADABLE };
  return { ok: true, curve: { form: "y", of, ...(op ? { op } : {}), ...(usesTrig(of) ? { trig: true as const } : {}) } };
}

/** y = 2x − y and its like: y is on both sides, so it is read as an equation in x and y. */
function bothSides(of: MathJson, op?: Op): CurveReading {
  const graph = relate((x, y) => y - evaluate(of, { x, y }), op);
  if ("problem" in graph) return { ok: false, message: graph.problem };
  return { ok: true, curve: { form: "mixed", left: "y", right: of, ...(op ? { op } : {}), ...(usesTrig(of) ? { trig: true as const } : {}) } };
}
