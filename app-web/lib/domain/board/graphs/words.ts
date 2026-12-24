import { isLess, isStrict, holds, type Graph } from "./relation";
import { tidy } from "./ticks";

/** A graph in words, for the list beside it and for someone who cannot see it. */

/** "Circle, centre (2, −1), radius 3." Null for a graph with no such name. */
export function shapeWords(g: Graph): string | null {
  const s = g.k === "both" ? g.shape : null;
  const at = s && "x" in s ? `(${tidy(s.x)}, ${tidy(s.y)})` : "";
  if (s?.k === "circle") return `Circle, centre ${at}, radius ${tidy(s.r)}`;
  if (s?.k === "ellipse") return `Ellipse, centre ${at}, ${tidy(s.rx * 2)} wide and ${tidy(s.ry * 2)} high`;
  if (s?.k === "sideways") return `Parabola on its side, turning at ${at} and opening to the ${s.opens}`;
  return null;
}

/** The side of its edge an inequality is true on: "below the line". Null when it is not an inequality. */
export function sideWords(g: Graph): string | null {
  if (!g.op) return null;
  if (g.k === "up") return isLess(g.op) ? "to the left of the line" : "to the right of the line";
  if (g.k === "fn") return `${isLess(g.op) ? "below" : "above"} the ${g.straight ? "line" : "curve"}`;
  const s = g.shape;
  if (s?.k === "circle" || s?.k === "ellipse") return `${holds(g, s.x, s.y) ? "inside" : "outside"} the ${s.k}`;
  if (s?.k === "sideways") return `${holds(g, s.x + (s.opens === "right" ? 0.01 : -0.01), s.y) ? "inside" : "outside"} the curve`;
  return "on one side of the curve";
}

const sentence = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** Everything there is to say about one inequality: which side, and whether the edge itself counts. */
export function regionWords(g: Graph): string | null {
  const side = sideWords(g);
  if (!side || !g.op) return null;
  return `${sentence(side)}. ${isStrict(g.op) ? "Dashed: points on the edge are not included." : "Solid: points on the edge are included."}`;
}

/** What a graph is, in a line: "Circle, centre (0, 0), radius 5." or which side is shaded. Null for a plain curve. */
export function graphWords(g: Graph): string | null {
  const [shape, region] = [shapeWords(g), regionWords(g)];
  return shape && region ? `${shape}. ${region}` : (region ?? shape);
}

/** A bare rule is y = the rule; anything with a sign in it is shown as typed. */
export const asWritten = (latex: string) => (/[=<>≤≥]|\\(?:leqslant|leq|le|geqslant|geq|ge|lt|gt)(?![a-zA-Z])/.test(latex) ? latex : `y=${latex}`);
