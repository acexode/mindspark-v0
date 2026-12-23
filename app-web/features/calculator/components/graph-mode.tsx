"use client";

import { useDeferredValue, useMemo } from "react";
import { curveOf, fit, hasTrig, pointsOf, pointWords, type Curve, type Frame } from "@/lib/domain/calculator/graph";
import { GRAPH_KEYS, inWords } from "@/lib/domain/calculator/keys";
import { read } from "@/lib/domain/calculator/read";
import { actOnCurve, setDesk, useDesk } from "../store";
import { useSumKeys } from "../use-keyboard";
import { GraphPlot } from "./graph-plot";
import { Keypad } from "./keypad";
import { AngleSwitch } from "./settings";
import { SumLine } from "./sum-line";

const X = { n: 1.37, x: null };
const setFrame = (frame: Frame) => setDesk(({ graph }) => ({ graph: { ...graph, frame } }));

/** One or two curves, drawn as they are typed, with the points an exam asks for. */
export function GraphMode() {
  const { graph } = useDesk();
  const { lines, on, frame } = graph;
  const mode = lines[0].mode;
  const [first, second] = [lines[0].tokens, lines[1].tokens];
  const drawn = useMemo(() => [curveOf(first, mode), curveOf(second, mode)], [first, second, mode]);
  const curves = useMemo(() => drawn.map((d): Curve | null => (d && "curve" in d ? d.curve : null)), [drawn]);
  const there = useMemo(() => curves.filter((c): c is Curve => c !== null), [curves]);
  const trig = hasTrig(first) || hasTrig(second);
  const doFit = () => setFrame(fit(there, trig, mode));
  useSumKeys(actOnCurve, doFit, true);

  // Looking for crossings takes a moment, so it follows a drag and does not hold it up.
  const settled = useDeferredValue(frame);
  const points = useMemo(() => pointsOf(there, settled.x0, settled.x1), [there, settled]);
  const words = pointWords(points);
  const problem = drawn[on] && "error" in drawn[on] && !drawn[on].error.unfinished ? drawn[on].error.message : null;

  return (
    <div className="cal-body cal-graph">
      <GraphPlot curves={curves} points={points} frame={frame} angles={trig && mode === "deg"} onFrame={setFrame} onFit={doFit} label={there.length ? `Graph. ${words.map((w) => `${w.name} ${w.at}`).join(". ")}` : "Empty graph"} />
      <div className="cal-graph__lines">
        {lines.map((line, i) => (
          <div key={i} className="cal-rule" data-on={on === i || undefined}>
            <button type="button" aria-pressed={on === i} aria-label={`Type the ${i ? "second" : "first"} curve`} onClick={() => setDesk({ graph: { ...graph, on: i as 0 | 1 } })}>
              <span className="cal-rule__mark" data-curve={i} aria-hidden />
              <i>y</i>
              <sub>{i + 1}</sub> =
            </button>
            <div className="cal-line" role="img" aria-label={line.tokens.length ? inWords(line.tokens) : "Nothing typed yet"} onClick={() => on !== i && setDesk({ graph: { ...graph, on: i as 0 | 1 } })}>
              <SumLine tokens={line.tokens} reading={read(line.tokens, mode, X)} cursor={on === i ? line.cursor : undefined} onPlace={on === i ? (to) => actOnCurve({ do: "move", to }) : undefined} />
            </div>
          </div>
        ))}
        <div className="cal-found">
          {problem ? <p className="cal-message">{problem}</p> : words.length ? words.map((w) => <p key={w.name}>{w.name} <b>{w.at}</b></p>) : <p>{there.length ? "Nothing to mark in this window." : "Type a rule such as x² − 4. Add a second to see where they meet."}</p>}
        </div>
        {trig && <AngleSwitch mode={mode} onMode={(m) => actOnCurve({ do: "mode", mode: m })} />}
      </div>
      <Keypad keys={GRAPH_KEYS} columns={5} act={actOnCurve} onEquals={doFit} />
    </div>
  );
}
