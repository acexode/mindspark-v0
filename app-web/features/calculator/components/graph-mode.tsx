"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { isStrict, type Graph } from "@/lib/domain/board/graphs/relation";
import { cutOff, fit, graphNotes, hasTrig, pointsOf, pointWords, square, type Frame } from "@/lib/domain/calculator/graph";
import { GRAPH_KEYS, inWords } from "@/lib/domain/calculator/keys";
import { graphOfRule, isWhole, readRule } from "@/lib/domain/calculator/rule";
import { actOnCurve, setDesk, useDesk } from "../store";
import { useSumKeys } from "../use-keyboard";
import { GraphPlot } from "./graph-plot";
import { Keypad } from "./keypad";
import { AngleSwitch, ShadeSwitch } from "./settings";
import { SumLine } from "./sum-line";

const setFrame = (frame: Frame) => setDesk(({ graph }) => ({ graph: { ...graph, frame } }));

/** One or two graphs, drawn as they are typed, with the points an exam asks for. */
export function GraphMode() {
  const { graph } = useDesk();
  const { lines, on, unwanted } = graph;
  const mode = lines[0].mode;
  const [first, second] = [lines[0].tokens, lines[1].tokens];
  const drawn = useMemo(() => [graphOfRule(first, mode), graphOfRule(second, mode)], [first, second, mode]);
  const graphs = useMemo(() => drawn.map((d): Graph | null => (d && "graph" in d ? d.graph : null)), [drawn]);
  const there = useMemo(() => graphs.filter((g): g is Graph => g !== null), [graphs]);
  const trig = hasTrig(first) || hasTrig(second);
  const shaded = there.some((g) => g.op);

  const [size, setSize] = useState({ w: 336, h: 200 });
  const onSize = useCallback((w: number, h: number) => setSize({ w, h }), []);
  const frame = useMemo(() => square(graph.frame, there, size.w, size.h), [graph.frame, there, size]);
  const doFit = () => setFrame(fit(there, trig, mode));
  useSumKeys(actOnCurve, doFit, true);
  // A circle that has just been typed is shown whole. After that the window is the student's to move.
  useEffect(() => {
    setDesk(({ graph: now }) => (cutOff(there, now.frame) ? { graph: { ...now, frame: fit(there, trig, mode) } } : {}));
  }, [there, trig, mode]);

  // Looking for crossings takes a moment, so it follows a drag and does not hold it up.
  const settled = useDeferredValue(frame);
  const points = useMemo(() => pointsOf(there, settled), [there, settled]);
  const words = pointWords(points);
  const notes = useMemo(() => graphNotes(there, settled, unwanted), [there, settled, unwanted]);
  const state = drawn[on];
  const error = state && "error" in state ? state.error : null;
  const use = (i: number) => setDesk({ graph: { ...graph, on: i as 0 | 1 } });

  return (
    <div className="cal-body cal-graph">
      <GraphPlot
        graphs={graphs}
        points={points}
        frame={frame}
        angles={trig && mode === "deg"}
        unwanted={unwanted}
        onFrame={setFrame}
        onFit={doFit}
        onSize={onSize}
        label={there.length ? `Graph. ${[...notes.map((n) => n.replace(/\.$/, "")), ...words.map((w) => `${w.name} ${w.at}`)].join(". ")}` : "Empty graph"}
      />
      <div className="cal-graph__lines">
        {lines.map((line, i) => {
          const op = graphs[i]?.op;
          return (
            <div key={i} className="cal-rule" data-on={on === i || undefined}>
              <button type="button" aria-pressed={on === i} aria-label={`Type the ${i ? "second" : "first"} graph`} onClick={(e) => {
                  use(i);
                  // Typing comes next, and Enter must then draw and not press this button again.
                  e.currentTarget.closest<HTMLElement>(".cal")?.focus();
                }}>
                <span className="cal-rule__mark" data-curve={i} data-dashed={shaded ? op && isStrict(op) : i === 1} aria-hidden />
                {!isWhole(line.tokens) && (
                  <span>
                    <i>y</i>
                    <sub>{i + 1}</sub> =
                  </span>
                )}
              </button>
              <div className="cal-line" role="img" aria-label={line.tokens.length ? inWords(line.tokens) : "Nothing typed yet"} onClick={() => on !== i && use(i)}>
                <SumLine tokens={line.tokens} reading={readRule(line.tokens, mode)} cursor={on === i ? line.cursor : undefined} onPlace={on === i ? (to) => actOnCurve({ do: "move", to }) : undefined} />
              </div>
            </div>
          );
        })}
        <div className="cal-found">
          {error && !error.unfinished && <p className="cal-message">{error.message}</p>}
          {error?.unfinished && isWhole(lines[on].tokens) && <p>{error.message}</p>}
          {!error && notes.map((n) => <p key={n}>{n}</p>)}
          {!error && words.map((w) => <p key={w.name}>{w.name} <b>{w.at}</b></p>)}
          {!error && !words.length && !notes.length && <p>{there.length ? "Nothing to mark in this window." : "Type a rule such as x² − 4, or an inequality such as y < 2x + 1."}</p>}
        </div>
        {(trig || shaded) && (
          <div className="cal-graph__switches">
            {shaded && <ShadeSwitch unwanted={unwanted} onChange={(yes) => setDesk({ graph: { ...graph, unwanted: yes } })} />}
            {trig && <AngleSwitch mode={mode} onMode={(m) => actOnCurve({ do: "mode", mode: m })} />}
          </div>
        )}
      </div>
      <Keypad keys={GRAPH_KEYS} columns={6} act={actOnCurve} onEquals={doFit} />
    </div>
  );
}
