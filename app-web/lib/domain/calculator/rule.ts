import { isStraight, relate, type Graph, type Op } from "@/lib/domain/board/graphs/relation";
import { read, valueAt, type Reading } from "./read";
import { CalcError, type AngleMode, type Token } from "./types";

/**
 * A line of the graphing mode, typed on the calculator's own keys and read by the same reader as a sum:
 *
 *   x² − 4              y = x² − 4
 *   y < 2x + 1          an inequality
 *   x² + y² = 25        an equation in x and y
 *   x ≥ 3               an upright line and one side of it
 */
export const RELATIONS = ["=", "<", "≤", ">", "≥"];
const OPS: Record<string, Op | undefined> = { "<": "<", "≤": "<=", ">": ">", "≥": ">=" };
const isRelation = (t: Token) => typeof t === "string" && RELATIONS.includes(t);

/** The line says for itself what y is, or needs no y: nothing is to be written in front of it. */
export const isWhole = (tokens: Token[]) => tokens.some((t) => t === "y" || isRelation(t));

/** Places to try a rule at. One of them works for any rule that has values at all. */
const TRIES = [1.37, 0.41, -1.3, 7.7, -7.7, 40.3];

function problemIn(tokens: Token[], mode: AngleMode): CalcError | null {
  let error: CalcError | null = null;
  for (const n of TRIES) {
    for (const m of tokens.includes("y") ? TRIES : [1]) {
      const r = read(tokens, mode, { n, x: null }, { n: m, x: null });
      if (r.answer) return null;
      error ??= r.error;
    }
  }
  return error;
}

/** The graph, or why the line cannot be drawn. Null for an empty line. */
export function graphOfRule(tokens: Token[], mode: AngleMode): { graph: Graph } | { error: CalcError } | null {
  if (!tokens.length) return null;
  const at = tokens.findIndex(isRelation);
  if (at < 0) {
    const error = tokens.includes("y") ? new CalcError("Now type =, < or > and the other side.", true) : problemIn(tokens, mode);
    if (error) return { error };
    const f = (x: number) => valueAt(tokens, mode, x);
    return { graph: { k: "fn", f, straight: isStraight(f) } };
  }
  const [left, right] = [tokens.slice(0, at), tokens.slice(at + 1)];
  if (right.some(isRelation)) return { error: new CalcError("One sign to a line. Put the other on the second line.") };
  if (!right.length) return { error: new CalcError("Now type the other side.", true) };
  const error = problemIn(left, mode) ?? problemIn(right, mode);
  if (error) return { error };
  const graph = relate((x, y) => valueAt(left, mode, x, y) - valueAt(right, mode, x, y), OPS[tokens[at] as string]);
  return "problem" in graph ? { error: new CalcError(graph.problem) } : { graph };
}

/** How to draw the line, each side of its sign read on its own. */
export function readRule(tokens: Token[], mode: AngleMode): Pick<Reading, "raised" | "rooted" | "implied"> {
  const out: Pick<Reading, "raised" | "rooted" | "implied"> = { raised: [], rooted: [], implied: [] };
  const v = { n: 1.37, x: null };
  let from = 0;
  for (let i = 0; i <= tokens.length; i += 1) {
    if (i < tokens.length && !isRelation(tokens[i]!)) continue;
    const r = read(tokens.slice(from, i), mode, v, v);
    for (const kind of ["raised", "rooted", "implied"] as const) out[kind].push(...r[kind].map((s) => ({ from: s.from + from, to: s.to + from })));
    from = i + 1;
  }
  return out;
}
