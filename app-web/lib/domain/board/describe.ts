import type { GeoObject, ObjectId, Radius, Shapes } from "./geometry/types";
import { radiusOf } from "./geometry/evaluate";
import { tidy } from "./graphs/ticks";
import { boxOf } from "./edit";
import { graphOf } from "./graphs/curve";
import type { CurveReading } from "./graphs/read";
import { asWritten, graphWords, sideWords } from "./graphs/words";
import { HIGHLIGHTS, type BoardDoc, type BoardItem, type Curve, type Highlight, type Ink } from "./types";

/** The board in words: what a screen reader is given, and what goes to the tutor beside a picture. */
export const INK_NAMES: Record<Ink | Highlight, string> = { ink: "ink", blue: "blue", red: "red", green: "green", violet: "violet", sun: "yellow", leaf: "green", rose: "pink" };
export const PAPER_NAMES = { plain: "Plain", lined: "Lined", squared: "Squared", graph: "Graph" } as const;

export interface Listed {
  id: string;
  kind: "item" | "geo" | "curve";
  name: string;
  /** Where it is, or how it was made. */
  detail: string;
  given?: boolean;
}

const at = (x: number, y: number) => `(${tidy(x, 1)}, ${tidy(y, 1)})`;

export function describeItem(item: BoardItem): Listed {
  const b = boxOf(item);
  const size = `${tidy(b.maxX - b.minX, 1)} by ${tidy(b.maxY - b.minY, 1)}`;
  const base = { id: item.id, kind: "item" as const };
  const colour = INK_NAMES[item.ink];
  switch (item.k) {
    case "pen":
      return { ...base, name: `Pen stroke, ${colour}`, detail: `about ${size} squares, near ${at((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2)}` };
    case "marker":
      return { ...base, name: `Highlight, ${colour}`, detail: `near ${at((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2)}` };
    case "line":
    case "arrow":
      return { ...base, name: `${item.k === "line" ? "Line" : "Arrow"}, ${colour}`, detail: `from ${at(item.a.x, item.a.y)} to ${at(item.b.x, item.b.y)}` };
    case "rect":
    case "ellipse":
      return { ...base, name: `${item.k === "rect" ? "Rectangle" : "Ellipse"}, ${colour}`, detail: `${size} squares, centre ${at((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2)}` };
    case "text":
      return { ...base, name: `“${item.text.replace(/\s+/g, " ").slice(0, 60)}”`, detail: `words, at ${at(item.at.x, item.at.y)}` };
    case "maths":
      return { ...base, name: `$${item.text}$`, detail: `maths, at ${at(item.at.x, item.at.y)}` };
  }
}

/** "AB" for something through A and B; the letter for a point; the id only when there is nothing better. */
export function nameOf(objects: readonly GeoObject[], id: ObjectId): string {
  const o = objects.find((other) => other.id === id);
  if (!o) return id;
  const letter = (p: ObjectId) => objects.find((other) => other.id === p)?.label ?? p;
  switch (o.k) {
    case "segment":
    case "ray":
    case "line":
      return `${letter(o.a)}${letter(o.b)}`;
    case "circle":
      return `the circle, centre ${letter(o.c)}`;
    case "arc":
      return `the arc from ${letter(o.c)}`;
    case "perp":
      return `the perpendicular through ${letter(o.p)}`;
    case "parallel":
      return `the parallel through ${letter(o.p)}`;
    default:
      return o.label ?? o.id;
  }
}

export function describeRadius(objects: readonly GeoObject[], r: Radius, shapes: Shapes): string {
  const cm = radiusOf(r, shapes);
  const width = cm === null ? "" : `${tidy(cm, 1)} cm`;
  return "len" in r ? width : `the length ${nameOf(objects, r.from)}${nameOf(objects, r.to)}${width ? `, ${width}` : ""}`;
}

export function describeObject(objects: readonly GeoObject[], o: GeoObject, shapes: Shapes): Listed {
  const name = (id: ObjectId) => nameOf(objects, id);
  const s = shapes.get(o.id);
  const base = { id: o.id, kind: "geo" as const, given: o.given };
  const place = s?.k === "point" ? at(s.x, s.y) : "not on the paper just now";
  switch (o.k) {
    case "point":
      return { ...base, name: `Point ${o.label ?? ""}`, detail: place };
    case "on":
      return { ...base, name: `Point ${o.label ?? ""}`, detail: `on ${name(o.of)}, ${place}` };
    case "meet":
      return { ...base, name: `Point ${o.label ?? ""}`, detail: `where ${name(o.a)} meets ${name(o.b)}, ${place}` };
    case "mid":
      return { ...base, name: `Point ${o.label ?? ""}`, detail: `middle of ${name(o.a)}${name(o.b)}, ${place}` };
    case "segment":
      return { ...base, name: `${name(o.id)} joined`, detail: s?.k === "line" ? `${tidy(s.max, 1)} cm long` : "its ends are in the same place" };
    case "ray":
      return { ...base, name: `Line from ${name(o.a)} through ${name(o.b)}`, detail: "goes on past the second point" };
    case "line":
      return { ...base, name: `Line through ${name(o.a)} and ${name(o.b)}`, detail: "goes on both ways" };
    case "circle":
      return { ...base, name: `Circle, centre ${name(o.c)}`, detail: `through ${name(o.p)}${s?.k === "circle" ? `, radius ${tidy(s.r, 1)} cm` : ""}` };
    case "arc":
      return { ...base, name: `${o.from === undefined ? "Compass circle" : "Compass arc"}, centre ${name(o.c)}`, detail: `width ${describeRadius(objects, o.r, shapes)}` };
    case "perp":
    case "parallel":
      return { ...base, name: `Line through ${name(o.p)}`, detail: `${o.k === "perp" ? "at right angles" : "parallel"} to ${name(o.l)}` };
  }
}

/** A graph in the list: what it is and which side is shaded, once it has been read. */
function describeCurve(doc: BoardDoc, c: Curve, reading: CurveReading | undefined): Listed {
  const graph = reading?.ok ? graphOf(reading.curve, Boolean(doc.degrees)) : null;
  const words = graph && graphWords(graph);
  return { id: c.id, kind: "curve", name: `$${asWritten(c.latex)}$`, detail: `graph, ${INK_NAMES[c.ink]}${c.hidden ? ", hidden" : ""}${words ? `. ${words}` : ""}` };
}

export function describeBoard(doc: BoardDoc, shapes: Shapes, readings: Readonly<Record<string, CurveReading>> = {}): Listed[] {
  return [
    ...doc.curves.map((c) => describeCurve(doc, c, readings[c.latex])),
    ...doc.geo.map((o) => describeObject(doc.geo, o, shapes)),
    ...doc.items.map(describeItem),
  ];
}

/** What the shading shows, in words: "Shaded: below the line, and to the right of the line." */
function describeShading(doc: BoardDoc, readings: Readonly<Record<string, CurveReading>>): string {
  const sides = doc.curves.flatMap((c) => {
    const reading = readings[c.latex];
    const graph = reading?.ok && !c.hidden ? graphOf(reading.curve, Boolean(doc.degrees)) : null;
    const side = graph && sideWords(graph);
    return side ? [side] : [];
  });
  if (!sides.length) return "";
  return doc.shade === "unwanted" ? ` The part left clear is ${sides.join(" and ")}.` : ` Shaded: ${sides.join(" and ")}.`;
}

/** A sentence or two for the picture itself. */
export function summarise(doc: BoardDoc, readings: Readonly<Record<string, CurveReading>> = {}): string {
  const strokes = doc.items.filter((i) => i.k === "pen" || i.k === "marker").length;
  const others = doc.items.length - strokes;
  const parts = [
    [doc.curves.length, "graph"],
    [doc.geo.length, "exact object"],
    [strokes, "stroke"],
    [others, "shape or label"],
  ] as const;
  const said = parts.filter(([n]) => n > 0).map(([n, word]) => `${n} ${n === 1 ? word : word === "shape or label" ? "shapes and labels" : `${word}s`}`);
  return `${PAPER_NAMES[doc.paper]} paper. ${said.length ? said.join(", ") : "Nothing drawn yet"}.${describeShading(doc, readings)}`;
}

export const isHighlight = (ink: Ink | Highlight): ink is Highlight => (HIGHLIGHTS as readonly string[]).includes(ink);
