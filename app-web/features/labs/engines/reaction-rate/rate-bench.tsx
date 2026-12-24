"use client";

import { useRef, useState } from "react";
import { ArrowDown, Drop, HandPalm, Timer } from "@phosphor-icons/react";
import { crossGone, crossShows, dilutedConcentration, type RateBench as Bench } from "@/lib/domain/simulations/reaction-rate/model";
import { roundTo } from "@/lib/domain/simulations/random";
import { formatValue, useFrameLoop } from "../../use-lab-motion";
import { Picks } from "../picks";
import { CrossView } from "./cross-view";
import { FlaskApparatus } from "./flask-apparatus";

interface Props {
  bench: Bench;
  /** cm³ of dilute acid added each time. */
  acid: number;
  seed: number;
  onRecord: (values: Record<string, number>, row: number) => void;
}

const FAST = 3;

type Mixture = number | "Z";
type Run = { state: "ready" } | { state: "running"; t: number } | { state: "stopped"; t: number };

/** Measure a mixture out, add the acid, watch the cross from above, and stop the watch the moment it can no longer be seen. */
export function RateBench({ bench, acid, seed, onRecord }: Props) {
  // Strongest first, as in the method: the quickest run teaches what "gone" looks like.
  const volumes = [...bench.volumes].reverse();
  const [mixture, setMixture] = useState<Mixture>(volumes[0]);
  const [run, setRun] = useState<Run>({ state: "ready" });
  const [fast, setFast] = useState(true);
  const [zTime, setZTime] = useState<number | null>(null);
  const clock = useRef(0);

  const z = mixture === "Z";
  const volume = z ? bench.total : mixture;
  const gone = crossGone(z ? bench.unknown : dilutedConcentration(volume, bench), bench, seed);
  const running = run.state === "running";
  const seconds = run.state === "ready" ? 0 : run.t;
  const shows = run.state === "ready" ? 1 : crossShows(seconds, gone);

  useFrameLoop(running, (dt) => {
    clock.current += dt * (fast ? FAST : 1);
    setRun({ state: "running", t: clock.current });
  });

  const choose = (m: Mixture) => {
    setMixture(m);
    setRun({ state: "ready" });
  };
  const start = () => {
    clock.current = 0;
    setRun({ state: "running", t: 0 });
  };
  const stop = () => {
    const t = roundTo(clock.current, 1);
    setRun({ state: "stopped", t });
    if (z) setZTime(t);
  };
  const write = () => {
    if (z || run.state !== "stopped") return;
    onRecord({ volume, water: bench.total - volume, time: run.t }, volumes.indexOf(volume));
    const next = volumes[volumes.indexOf(volume) + 1];
    choose(next ?? "Z");
  };

  return (
    <div className="opt-lab">
      <div className="rate-views">
        <figure className="lab-apparatus">
          <FlaskApparatus thiosulphate={volume} water={bench.total - volume} total={bench.total} acid={acid} z={z} mixed={run.state !== "ready"} shows={shows} />
          <figcaption className="sr-only">
            {run.state === "ready" ? `Measured out: ${volume} cm³ of ${z ? "solution Z" : `thiosulphate and ${bench.total - volume} cm³ of water`}, and ${acid} cm³ of acid. A flask stands on a paper with a cross.` : "The acid is in the flask and the liquid is turning cloudy."}
          </figcaption>
        </figure>
        <figure className="rate-look">
          <CrossView shows={shows} filled={run.state !== "ready"} />
          <figcaption>
            Looking down through the flask
            <span className="sr-only" aria-live="assertive">{run.state === "ready" ? "" : seen(shows)}</span>
          </figcaption>
        </figure>
      </div>

      <div className="opt-below">
        <div className="lab-controls">
          <Picks
            legend={<>Thiosulphate, in cm³, made up to {bench.total} cm³ with water; or solution Z</>}
            options={[...volumes, "Z" as const].map((v) => ({ value: v as Mixture, label: v }))}
            value={mixture}
            disabled={running}
            onChange={choose}
          />
          <div className="segmented lab-speed" role="group" aria-label="Clock speed">
            <button type="button" className="segmented__btn" aria-pressed={!fast} onClick={() => setFast(false)} disabled={running}>Real time</button>
            <button type="button" className="segmented__btn" aria-pressed={fast} onClick={() => setFast(true)} disabled={running}>{FAST}× faster</button>
          </div>
          {zTime !== null && (
            <p className="lab-reading">
              Solution Z took <strong className="num">{formatValue(zTime, 1)} s</strong>. Keep this time: you need it after you have plotted your graph.
            </p>
          )}
        </div>

        <div className="lab-controls">
          <div className="lab-watch" role="timer" aria-live="off">
            <Timer size={20} aria-hidden />
            <span className="lab-watch__time num">{formatValue(seconds, 1)}<small>s</small></span>
            <span className="lab-watch__count">{z ? "Solution Z" : <><span className="num">{volume}</span> cm³ of thiosulphate</>}</span>
          </div>
          <div className="lab-controls__row">
            {run.state === "ready" && (
              <button type="button" className="btn btn--primary" onClick={start}>
                <Drop size={18} weight="fill" aria-hidden /> Add the acid and start the clock
              </button>
            )}
            {running && (
              <button type="button" className="btn btn--primary" onClick={stop}>
                <HandPalm size={18} weight="fill" aria-hidden /> Stop: the cross has gone
              </button>
            )}
            {run.state === "stopped" && !z && (
              <button type="button" className="btn btn--primary" onClick={write}>
                <ArrowDown size={18} aria-hidden /> Write it in the table and rinse
              </button>
            )}
            {run.state === "stopped" && (
              <button type="button" className="btn btn--secondary" onClick={() => setRun({ state: "ready" })}>Time it again</button>
            )}
          </div>
          <p className="lab-reading" aria-live="polite">
            {run.state === "ready"
              ? z
                ? "Solution Z has no label. Time it in the same way, with no water added."
                : "Swirl once, then keep your eye on the cross."
              : running
                ? "Stop the watch the moment you can no longer see any of the cross."
                : `You stopped the watch at ${formatValue(seconds, 1)} s.${shows > 0.12 ? " Look down again: is the cross really gone?" : ""}`}
          </p>
        </div>
      </div>
    </div>
  );
}

/** What can be seen of the cross, for someone who listens to the page. Said only when it changes. */
function seen(shows: number): string {
  if (shows > 0.75) return "The cross is clear.";
  if (shows > 0.4) return "The liquid is cloudy. The cross is dim.";
  if (shows > 0.12) return "The cross is faint.";
  if (shows > 0) return "The cross is very faint, nearly gone.";
  return "The cross has gone.";
}
