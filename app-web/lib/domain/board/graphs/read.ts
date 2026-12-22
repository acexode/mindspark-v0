import { cleanLatex, containsHead, parseLatex, type MathJson } from "@/lib/domain/maths-workspace/engine";
import { evaluate, freeSymbols } from "@/lib/domain/maths-workspace/evaluate";
import { usesTrig, type ReadCurve } from "./curve";

/**
 * Reading what a student types for a graph. Runs on the server (the Compute Engine is large); the browser gets the
 * tree. Anything we cannot plot gets a plain reason, never a guess.
 */
export type CurveReading = { ok: true; curve: ReadCurve } | { ok: false; message: string };

const UNREADABLE = "That can't be read as a graph. Try something like y = x² − 3x + 2.";
const PROBES = [-3.3, -1.7, -0.6, 0.4, 1.3, 2.9, 5.2, 47];

export function readCurve(latex: string): CurveReading {
  const text = cleanLatex(latex).replace(/^f\s*\(\s*x\s*\)\s*=/, "y=").replace(/\\operatorname\{(sin|cos|tan|log|ln)\}/g, "\\$1 ").replace(/(^|[^\\a-z])(sin|cos|tan|log|ln)(?![a-z])/g, "$1\\$2 ");
  const sides = text.split("=");
  if (/[<>]|\\(?:le|ge|lt|gt|neq?|leq|geq)\b/.test(text)) return { ok: false, message: "Shading an inequality isn't here yet. Plot its edge with = instead." };
  if (sides.length > 2 || sides.some((s) => !s.trim())) return { ok: false, message: UNREADABLE };
  if (sides.length === 1) return explicit(sides[0]!);
  const [left, right] = sides as [string, string];
  if (/^\s*y\s*$/.test(left)) return explicit(right);
  if (/^\s*y\s*$/.test(right)) return explicit(left);

  const l = parse(left);
  const r = parse(right);
  if (!l || !r) return { ok: false, message: UNREADABLE };
  const letters = new Set([...freeSymbols(l), ...freeSymbols(r)]);
  const strange = strangers(letters);
  if (strange) return strange;
  if (!letters.has("y")) return upright(l, r, letters);
  const gap = (x: number, y: number) => evaluate(l, { x, y }) - evaluate(r, { x, y });
  const straight = PROBES.every((x) => {
    const [a, b, c] = [gap(x, 0), gap(x, 1), gap(x, 3)];
    return [a, b, c].some(Number.isNaN) || Math.abs(c - a - 3 * (b - a)) < 1e-6 * Math.max(1, Math.abs(a), Math.abs(c));
  });
  if (!straight) return { ok: false, message: "Mindspark can only plot this when y is on its own. Make y the subject first." };
  return { ok: true, curve: { form: "mixed", left: l, right: r, ...(usesTrig(l) || usesTrig(r) ? { trig: true as const } : {}) } };
}

function parse(side: string): MathJson | null {
  const json = parseLatex(side);
  return json === null || containsHead(json, "Error") ? null : json;
}

function strangers(letters: ReadonlySet<string>): CurveReading | null {
  const other = [...letters].find((s) => s !== "x" && s !== "y");
  return other ? { ok: false, message: `Use x and y only. Give ${other} a number first.` } : null;
}

function explicit(side: string): CurveReading {
  const of = parse(side);
  if (!of) return { ok: false, message: UNREADABLE };
  const letters = freeSymbols(of);
  const strange = strangers(letters);
  if (strange) return strange;
  if (letters.has("y")) return { ok: false, message: "y is on both sides. Make y the subject first." };
  if ([...PROBES, 0, 1].every((x) => Number.isNaN(evaluate(of, { x })))) return { ok: false, message: UNREADABLE };
  return { ok: true, curve: { form: "y", of, ...(usesTrig(of) ? { trig: true as const } : {}) } };
}

/** An equation in x alone: upright lines only make sense for x = a number. */
function upright(l: MathJson, r: MathJson, letters: ReadonlySet<string>): CurveReading {
  if (!letters.has("x")) return { ok: false, message: UNREADABLE };
  const gap = (x: number) => evaluate(l, { x }) - evaluate(r, { x });
  const slope = gap(1) - gap(0);
  const at = -gap(0) / slope;
  if (!Number.isFinite(at) || Math.abs(gap(5) - (gap(0) + 5 * slope)) > 1e-9) return { ok: false, message: "To plot this, write it as y = … ." };
  return { ok: true, curve: { form: "x", at } };
}
