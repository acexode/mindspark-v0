"use client";

import { useMemo, useState } from "react";
import type { ConstructionTool } from "@/lib/content/construction-schema";
import { describeRadius, nameOf } from "@/lib/domain/board/describe";
import type { NewObject } from "@/lib/domain/board/geometry/build";
import { crossings, evaluate } from "@/lib/domain/board/geometry/evaluate";
import { isLineKind, isPointKind, type GeoObject } from "@/lib/domain/board/geometry/types";
import { tidy } from "@/lib/domain/board/graphs/ticks";
import type { BoardStore } from "../engine/board";
import { make } from "../tools/geometry";
import { toolInfo, type ToolId } from "../tools/catalogue";
import { useBoard } from "./use-board";

type What = Extract<ToolId, "point" | "segment" | "ray" | "infinite" | "compass" | "circle" | "mid" | "perp" | "parallel"> | "meet";
const WORDS: Record<What, string> = {
  point: "A point, by its coordinates",
  meet: "A point where two things cross",
  compass: "A compass circle",
  segment: "Two points joined",
  ray: "A line from a point through another",
  infinite: "A line through two points",
  circle: "A circle through a point",
  mid: "The midpoint of two points",
  perp: "A perpendicular",
  parallel: "A parallel",
};
const ALL = Object.keys(WORDS) as What[];

/** Everything the geometry set can do, by choosing from lists: the whole of it works with a keyboard alone. */
export function GeometryForm({ board, allowed }: { board: BoardStore; allowed: readonly ConstructionTool[] | null }) {
  const geo = useBoard(board, (s) => s.doc.geo);
  const opening = useBoard(board, (s) => s.opening);
  const shapes = useMemo(() => evaluate(geo), [geo]);
  const [what, setWhat] = useState<What>("point");
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [x, setX] = useState("0");
  const [y, setY] = useState("0");
  const [cm, setCm] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const kinds = ALL.filter((w) => {
    const needs = w === "meet" ? undefined : toolInfo(w).needs;
    return !allowed || !needs || allowed.includes(needs);
  });
  const points = geo.filter(isPointKind);
  const others = geo.filter((o) => !isPointKind(o));
  const straight = geo.filter(isLineKind);

  const add = () => {
    setProblem(null);
    const build = (o: NewObject, said: string) => {
      make(board, (put) => void put(o), said);
    };
    if (what === "point") {
      const [px, py] = [Number(x.replace(",", ".")), Number(y.replace(",", "."))];
      if (!Number.isFinite(px) || !Number.isFinite(py) || Math.abs(px) > 1000 || Math.abs(py) > 1000) return setProblem("Type two numbers.");
      return build({ k: "point", x: px, y: py }, `Point marked at ${tidy(px)}, ${tidy(py)}.`);
    }
    const a = first;
    const b = second;
    if (what === "compass") {
      const width = cm.trim() === "" ? opening : { len: Number(cm.replace(",", ".")) };
      if (!a) return setProblem("Choose the centre.");
      if ("len" in width && !(width.len > 0 && width.len <= 60)) return setProblem("The width should be more than 0 cm.");
      board.set({ opening: width });
      return build({ k: "arc", c: a, r: width }, "Compass circle drawn.");
    }
    if (!a || !b || a === b) return setProblem("Choose two different things.");
    if (what === "meet") {
      const sa = shapes.get(a);
      const sb = shapes.get(b);
      const found = sa && sb ? crossings(sa, sb) : [null, null];
      if (!found[0] && !found[1]) return setProblem("Those two do not cross.");
      return make(board, (put) => found.forEach((p, n) => p && put({ k: "meet", a, b, n: n as 0 | 1 })), "Crossing marked.");
    }
    if (what === "perp" || what === "parallel") return build({ k: what, p: a, l: b }, "Line drawn.");
    if (what === "circle") return build({ k: "circle", c: a, p: b }, "Circle drawn.");
    return build({ k: what === "infinite" ? "line" : what, a, b } as NewObject, "Added.");
  };

  const pick = (label: string, value: string, set: (v: string) => void, from: GeoObject[]) => (
    <label className="bd-form__field">
      <span>{label}</span>
      <select value={value} onChange={(e) => set(e.target.value)}>
        <option value="">Choose</option>
        {from.map((o, i) => {
          // Two arcs from A are told apart by the order they were drawn.
          const name = nameOf(geo, o.id);
          const before = from.slice(0, i).filter((other) => nameOf(geo, other.id) === name).length;
          return (
            <option key={o.id} value={o.id}>
              {before ? `${name}, number ${before + 1}` : name}
            </option>
          );
        })}
      </select>
    </label>
  );

  return (
    <details className="bd-form">
      <summary>Add by typing</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label className="bd-form__field bd-form__field--wide">
          <span>What to add</span>
          <select value={what} onChange={(e) => { setWhat(e.target.value as What); setFirst(""); setSecond(""); }}>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {WORDS[k]}
              </option>
            ))}
          </select>
        </label>
        {what === "point" && (
          <>
            <label className="bd-form__field">
              <span>Across (x)</span>
              <input inputMode="decimal" value={x} onChange={(e) => setX(e.target.value)} />
            </label>
            <label className="bd-form__field">
              <span>Up (y)</span>
              <input inputMode="decimal" value={y} onChange={(e) => setY(e.target.value)} />
            </label>
          </>
        )}
        {what === "compass" && (
          <>
            {pick("Centre", first, setFirst, points)}
            <label className="bd-form__field">
              <span>Width in cm</span>
              <input inputMode="decimal" value={cm} placeholder={describeRadius(geo, opening, shapes)} onChange={(e) => setCm(e.target.value)} />
            </label>
          </>
        )}
        {what === "meet" && (<>{pick("This", first, setFirst, others)}{pick("crosses this", second, setSecond, others)}</>)}
        {(what === "perp" || what === "parallel") && (<>{pick("Through", first, setFirst, points)}{pick("To the line", second, setSecond, straight)}</>)}
        {(what === "segment" || what === "ray" || what === "infinite" || what === "mid") && (<>{pick("From", first, setFirst, points)}{pick("To", second, setSecond, points)}</>)}
        {what === "circle" && (<>{pick("Centre", first, setFirst, points)}{pick("Through", second, setSecond, points)}</>)}
        {problem && <p className="bd-form__problem" role="alert">{problem}</p>}
        <button type="submit" className="btn btn--secondary btn--sm bd-form__go">
          Add it
        </button>
      </form>
    </details>
  );
}
