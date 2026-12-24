"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Plus } from "@phosphor-icons/react";
import { FEATURE_WORDS } from "@/lib/domain/board/graphs/features";
import { openingAxes } from "@/lib/domain/board/graphs/frame";
import { AXIS_SCALES, tidy } from "@/lib/domain/board/graphs/ticks";
import { graphWords } from "@/lib/domain/board/graphs/words";
import { MAX_CURVES } from "@/lib/domain/board/schema";
import { INKS, type GraphMarks } from "@/lib/domain/board/types";
import { MathInput, type MathInputHandle } from "@/features/maths-workspace/components/math-input";
import { newItemId, type BoardStore } from "../engine/board";
import { featureFinder } from "../engine/features";
import { fnOf, graphFor, graphWindow, shownGraphs } from "../engine/graphs";
import { readEquation } from "../server/board-actions";
import { CurveRow } from "./curve-row";
import { RegionChoice } from "./region-choice";
import { ValueTable } from "./value-table";
import { useBoard } from "./use-board";

/** What can be marked, in the words that fit what is drawn. */
const marksFor = (round: boolean, regions: boolean): Array<{ key: keyof GraphMarks; label: string }> => [
  { key: "axes", label: "Where it crosses the axes" },
  { key: "turns", label: round ? "Turning points and centres" : "Turning points" },
  { key: "meets", label: regions ? "Corners of the region" : "Where curves meet" },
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
  // The list is worked out again when a graph changes, and once the paper has stopped moving.
  const [looked, look] = useState(0);
  useEffect(() => {
    const still = setTimeout(() => look((n) => n + 1), 180);
    return () => clearTimeout(still);
  }, [view]);
  const features = useMemo(() => finder(), [finder, doc, readings, looked]); // eslint-disable-line react-hooks/exhaustive-deps
  const trig = doc.curves.some((c) => {
    const r = readings[c.latex];
    return r?.ok && r.curve.form !== "x" && r.curve.trig;
  });

  const shown = shownGraphs({ doc, curves: board.curves }).map((s) => s.graph);
  const shaded = shown.filter((g) => g.op);
  const marks = marksFor(shown.some((g) => g.k === "both"), shaded.length > 1);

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
      const graph = graphFor(read.curve, false);
      const axes = first && graph ? openingAxes(graph) : null;
      const words = graph ? graphWords(graph) : null;
      board.set({ readings: { ...board.state.readings, [text]: read } });
      board.commit(
        {
          ...now,
          curves: [...now.curves, { id: newItemId(), latex: text, ink }],
          ...(first && now.items.length === 0 && now.geo.length === 0 ? { paper: "graph" as const } : {}),
          // School trigonometry is in degrees, and needs about 360 of them across the page.
          ...(axes ? { axes } : {}),
          ...(isTrig && first ? { degrees: true as const, axes: { x: 30, y: 0.5 } } : {}),
        },
        `Graph drawn. ${words ?? ""}`,
      );
      input.current?.setValue("");
      input.current?.focus();
    });
  };
  const change = (part: Partial<typeof doc>, said: string) => board.commit({ ...board.state.doc, ...part }, said);

  return (
    <div className="bd-graphs">
      <div className="bd-graphs__add">
        <MathInput ref={input} label="An equation or inequality to draw, for example y = x squared minus 4, or y < 2x + 1" placeholder="y=x^2-4" onChange={(v) => { setLatex(v); setProblem(null); }} onSubmit={add} />
        <button type="button" className="btn btn--primary bd-graphs__go" onClick={add} disabled={reading || !latex.trim()} aria-label="Draw this graph">
          <Plus size={20} weight="bold" aria-hidden />
        </button>
      </div>
      {problem && <p className="bd-form__problem" role="alert">{problem}</p>}

      {doc.curves.length > 0 && (
        <ul className="bd-curves" aria-label="Graphs on this board">
          {doc.curves.map((c) => (
            <CurveRow key={c.id} curve={c} reading={readings[c.latex]} degrees={Boolean(doc.degrees)} onChange={(next, said) => change({ curves: doc.curves.flatMap((o) => (o.id !== c.id ? [o] : next ? [next] : [])) }, said)} />
          ))}
        </ul>
      )}
      {shaded.length > 0 && (
        <RegionChoice
          graphs={shaded}
          window={graphWindow({ doc, view, size: board.state.size })}
          unwanted={doc.shade === "unwanted"}
          onChange={(yes) => change({ shade: yes ? "unwanted" : undefined }, yes ? "Shading the part that is not wanted." : "Shading the answer.")}
        />
      )}

      {doc.curves.length > 0 && (
        <>
          <fieldset className="bd-marks">
            <legend>Mark on the graph</legend>
            {marks.filter((m) => m.key !== "meets" || doc.curves.length > 1).map((m) => (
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
                    <li key={i} data-ink={f.kind === "meet" || f.kind === "corner" ? "ink" : curve?.ink}>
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
