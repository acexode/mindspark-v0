"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { Eye, EyeSlash, Plus, Trash } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { FEATURE_WORDS } from "@/lib/domain/board/graphs/features";
import { AXIS_SCALES, tidy } from "@/lib/domain/board/graphs/ticks";
import { MAX_CURVES } from "@/lib/domain/board/schema";
import { INKS, type GraphMarks } from "@/lib/domain/board/types";
import { MathInput, type MathInputHandle } from "@/features/maths-workspace/components/math-input";
import { latexToSpeech } from "@/lib/domain/read-aloud/latex";
import { newItemId, type BoardStore } from "../engine/board";
import { featureFinder } from "../engine/features";
import { fnOf } from "../engine/paint-graphs";
import { readEquation } from "../server/board-actions";
import { ValueTable } from "./value-table";
import { useBoard } from "./use-board";

const MARKS: Array<{ key: keyof GraphMarks; label: string }> = [
  { key: "axes", label: "Where it crosses the axes" },
  { key: "turns", label: "Turning points" },
  { key: "meets", label: "Where curves meet" },
];
const CURVE_INKS = ["blue", "red", "green", "violet", "ink"] as const satisfies readonly (typeof INKS)[number][];

/** Equations in, curves out: the list, the points to mark, the scale of each axis and a table of values. */
export function GraphPanel({ board }: { board: BoardStore }) {
  const doc = useBoard(board, (s) => s.doc);
  const readings = useBoard(board, (s) => s.readings);
  const view = useBoard(board, (s) => s.view);
  const input = useRef<MathInputHandle>(null);
  const [latex, setLatex] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [reading, start] = useTransition();
  const finder = useMemo(() => featureFinder(board), [board]);
  // `view` and `doc` are what the finder looks at; naming them keeps the list in step with the picture.
  const features = useMemo(() => finder(), [finder, doc, view, readings]); // eslint-disable-line react-hooks/exhaustive-deps
  const trig = doc.curves.some((c) => {
    const r = readings[c.latex];
    return r?.ok && r.curve.form !== "x" && r.curve.trig;
  });

  const add = () => {
    const text = latex.trim();
    if (!text || reading) return;
    if (doc.curves.length >= MAX_CURVES) return setProblem(`A board holds ${MAX_CURVES} graphs. Remove one first.`);
    start(async () => {
      const read = await readEquation(text);
      if (!read.ok) return setProblem(read.message);
      setProblem(null);
      const { doc: now } = board.state;
      const ink = CURVE_INKS.find((i) => !now.curves.some((c) => c.ink === i)) ?? "blue";
      const isTrig = read.curve.form !== "x" && read.curve.trig;
      const first = now.curves.length === 0;
      board.set({ readings: { ...board.state.readings, [text]: read } });
      board.commit(
        {
          ...now,
          curves: [...now.curves, { id: newItemId(), latex: text, ink }],
          ...(first && now.items.length === 0 && now.geo.length === 0 ? { paper: "graph" as const } : {}),
          // School trigonometry is in degrees, and needs about 360 of them across the page.
          ...(isTrig && first ? { degrees: true as const, axes: { x: 30, y: 0.5 } } : {}),
        },
        "Graph drawn.",
      );
      input.current?.setValue("");
      input.current?.focus();
    });
  };
  const change = (part: Partial<typeof doc>, said: string) => board.commit({ ...board.state.doc, ...part }, said);

  return (
    <div className="bd-graphs">
      <div className="bd-graphs__add">
        <MathInput ref={input} label="An equation to draw, for example y = x squared minus 4" placeholder="y=x^2-4" onChange={(v) => { setLatex(v); setProblem(null); }} onSubmit={add} />
        <button type="button" className="btn btn--primary bd-graphs__go" onClick={add} disabled={reading || !latex.trim()} aria-label="Draw this graph">
          <Plus size={20} weight="bold" aria-hidden />
        </button>
      </div>
      {problem && <p className="bd-form__problem" role="alert">{problem}</p>}

      {doc.curves.length > 0 && (
        <ul className="bd-curves" aria-label="Graphs on this board">
          {doc.curves.map((c) => {
            const r = readings[c.latex];
            return (
              <li key={c.id} className="bd-curve" data-ink={c.ink} data-hidden={c.hidden || undefined}>
                <button type="button" className="bd-curve__ink" aria-label={`Change the colour of ${latexToSpeech(c.latex)}`} onClick={() => change({ curves: doc.curves.map((o) => (o.id === c.id ? { ...o, ink: INKS[(INKS.indexOf(o.ink) + 1) % INKS.length]! } : o)) }, "Colour changed.")} />
                <span className="bd-curve__text">
                  <MathText text={`$${/=/.test(c.latex) ? c.latex : `y=${c.latex}`}$`} />
                  {r && !r.ok && <small>{r.message}</small>}
                </span>
                <button type="button" aria-label={c.hidden ? "Show this graph" : "Hide this graph"} onClick={() => change({ curves: doc.curves.map((o) => (o.id === c.id ? { id: o.id, latex: o.latex, ink: o.ink, ...(o.hidden ? {} : { hidden: true as const }) } : o)) }, c.hidden ? "Shown." : "Hidden.")}>
                  {c.hidden ? <EyeSlash size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
                </button>
                <button type="button" aria-label="Remove this graph" onClick={() => change({ curves: doc.curves.filter((o) => o.id !== c.id) }, "Graph removed.")}>
                  <Trash size={18} aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {doc.curves.length > 0 && (
        <>
          <fieldset className="bd-marks">
            <legend>Mark on the graph</legend>
            {MARKS.filter((m) => m.key !== "meets" || doc.curves.length > 1).map((m) => (
              <label key={m.key} className="bd-check">
                <input
                  type="checkbox"
                  checked={Boolean(doc.marks?.[m.key])}
                  onChange={(e) => {
                    change({ marks: { ...doc.marks, [m.key]: e.target.checked || undefined } }, e.target.checked ? "Marked." : "Unmarked.");
                  }}
                />
                {m.label}
              </label>
            ))}
            {features.length > 0 && (
              <ul className="bd-features" aria-label="Points marked">
                {features.map((f, i) => {
                  const curve = doc.curves.find((c) => c.id === f.curve);
                  return (
                    <li key={i} data-ink={f.kind === "meet" ? "ink" : curve?.ink}>
                      <strong>({tidy(f.x)}, {tidy(f.y)})</strong> {FEATURE_WORDS[f.kind]}
                    </li>
                  );
                })}
              </ul>
            )}
          </fieldset>
          <ValueTable curves={doc.curves.flatMap((c) => {
            const r = readings[c.latex];
            const fn = r?.ok ? fnOf(r.curve, Boolean(doc.degrees)) : null;
            return fn && !c.hidden ? [{ id: c.id, ink: c.ink, latex: c.latex, fn }] : [];
          })} step={doc.axes.x} />
        </>
      )}

      <fieldset className="bd-scales">
        <legend>One square stands for</legend>
        {(["x", "y"] as const).map((axis) => (
          <label key={axis}>
            <i>{axis}</i>
            <select aria-label={`${axis} axis: one square stands for`} value={doc.axes[axis]} onChange={(e) => change({ axes: { ...doc.axes, [axis]: Number(e.target.value) } }, "Scale changed.")}>
              {AXIS_SCALES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        ))}
        {trig && (
          <label className="bd-check bd-scales__deg">
            <input type="checkbox" checked={Boolean(doc.degrees)} onChange={(e) => change({ degrees: e.target.checked || undefined }, e.target.checked ? "In degrees." : "In radians.")} />
            Angles in degrees
          </label>
        )}
      </fieldset>
    </div>
  );
}
