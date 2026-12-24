"use client";

import { useState } from "react";
import { ArrowDown, Check, Clock, Hand } from "@phosphor-icons/react";
import { changeAt, finalLength, finalMass, initialMass, type OsmosisBench as Bench } from "@/lib/domain/simulations/osmosis/model";
import { decimalsOf } from "@/lib/domain/simulations/random";
import { formatValue, useFrameLoop, useReducedMotion } from "../../use-lab-motion";
import { OsmosisApparatus } from "./osmosis-apparatus";
import { StripRule } from "./strip-rule";

interface Props {
  bench: Bench;
  tissue: "potato" | "yam";
  solute: string;
  seed: number;
  onRecord: (values: Record<string, number>, row: number) => void;
}

/** Where a strip has got to: on the balance before, in its tube, out and wet, blotted, weighed and laid on the rule, written down. */
type Stage = "cut" | "in" | "wet" | "dry" | "rule" | "written";
/** Seconds the wait takes on screen. */
const WAIT_SECONDS = 5;

/** Weigh each strip and put it in its solution, let an hour go by, then take each out, blot it dry and weigh it again. */
export function OsmosisBench({ bench, tissue, solute, seed, onRecord }: Props) {
  const reduced = useReducedMotion();
  const [stages, setStages] = useState<Stage[]>(() => bench.concentrations.map(() => "cut"));
  const [tube, setTube] = useState(0);
  const [minutes, setMinutes] = useState(0);
  const [waiting, setWaiting] = useState(false);

  useFrameLoop(waiting, (dt) => {
    const next = Math.min(bench.minutes, minutes + (bench.minutes * dt) / WAIT_SECONDS);
    setMinutes(next);
    if (next >= bench.minutes) setWaiting(false);
  });

  const stage = stages[tube];
  const measured = Boolean(bench.stripLength);
  const onRule = stage === "rule";
  const over = minutes >= bench.minutes;
  const allIn = stages.every((s) => s !== "cut");
  const allDone = stages.every((s) => s === "written");
  const places = Math.max(1, ...bench.concentrations.map(decimalsOf));
  const label = (i: number) => (bench.concentrations[i] === 0 ? "distilled water" : `${formatValue(bench.concentrations[i], places)} mol dm⁻³ ${solute} solution`);
  const move = (to: Stage) => setStages((all) => all.map((s, i) => (i === tube ? to : s)));
  const nextWith = (wanted: Stage, after: Stage[]) => {
    const i = after.findIndex((s) => s === wanted);
    if (i >= 0) setTube(i);
  };

  const putIn = () => {
    onRecord({ concentration: bench.concentrations[tube], initial: initialMass(tube, seed) }, tube);
    const after = stages.map((s, i) => (i === tube ? ("in" as const) : s));
    setStages(after);
    if (after.every((s) => s !== "cut")) setTube(0);
    else nextWith("cut", after);
  };
  const write = () => {
    onRecord({ final: finalMass(tube, bench, seed, stage === "dry") }, tube);
    if (measured) move("rule");
    else finishStrip();
  };
  const writeLength = () => {
    onRecord({ length: finalLength(tube, bench, seed) }, tube);
    finishStrip();
  };
  const finishStrip = () => {
    const after = stages.map((s, i) => (i === tube ? ("written" as const) : s));
    setStages(after);
    nextWith("in", after);
  };
  const wait = () => (reduced ? setMinutes(bench.minutes) : setWaiting(true));

  const percent = (i: number) => (over && stages[i] !== "cut" ? 100 * (finalMass(i, bench, seed, true) / initialMass(i, seed) - 1) : changeAt(bench.concentrations[i], minutes, bench));
  const onBalance = stage === "cut" || stage === "wet" || stage === "dry" || stage === "written";
  const mass = stage === "cut" ? initialMass(tube, seed) : finalMass(tube, bench, seed, stage !== "wet");
  const out = (onBalance || onRule) && !waiting ? { percent: stage === "cut" ? 0 : percent(tube), wet: stage === "wet", mass: onRule ? null : mass } : null;
  const feel = !over || stage === "cut" ? "" : percent(tube) > 3 ? "It feels firm and stays level when you hold one end." : percent(tube) > -4 ? "It bends a little when you hold one end." : "It is soft and hangs down when you hold one end.";

  return (
    <div className="lab-bench">
      <figure className="lab-apparatus">
        <OsmosisApparatus rule={onRule ? finalLength(tube, bench, seed) : null} tissue={tissue} selected={tube} minutes={minutes} out={out} tubes={bench.concentrations.map((concentration, i) => ({ concentration, inside: stages[i] === "in", percent: percent(i) }))} />
        <figcaption className="sr-only">
          {bench.concentrations.length} tubes of {solute} solution with a strip of {tissue} for each, a balance and a clock. {feel}
        </figcaption>
      </figure>

      <div className="lab-controls">
        <div className="osm-tubes" role="group" aria-label={`Tubes, in mol dm⁻³ of ${solute}`}>
          {bench.concentrations.map((c, i) => (
            <button key={c} type="button" aria-pressed={i === tube} disabled={waiting} onClick={() => setTube(i)} data-written={stages[i] === "written" || undefined}>
              {formatValue(c, places)}
              {stages[i] === "written" && <Check size={12} weight="bold" aria-label="weighed" />}
            </button>
          ))}
        </div>

        <div className="salt-panel__head">
          <h3>{waiting ? "Waiting" : `The strip for ${label(tube)}`}</h3>
          <p>
            {waiting
              ? "Water is moving in or out of the cells. Watch the strips."
              : !allIn
                ? measured ? `Every strip is cut ${bench.stripLength} mm long. Weigh each one before it goes in, and write it down.` : "Weigh each strip before it goes in, and write it down."
                : !over
                  ? `Every strip is in. Leave them for ${bench.minutes} minutes.`
                  : allDone
                    ? measured ? "Every strip is weighed and measured. Now work out the changes." : "Every strip is weighed. Now work out the change and the percentage change."
                    : onRule
                      ? "Now lay the strip straight along the rule, one end at zero, and read its length."
                    : "Take the strip out, blot off the water on its surface, and weigh it."}
          </p>
        </div>

        {onRule ? (
          <figure className="osm-measure">
            <StripRule tissue={tissue} percent={percent(tube)} mm={finalLength(tube, bench, seed)} />
            <figcaption aria-live="polite">
              <span>Rule reads</span>
              <strong className="num">{formatValue(finalLength(tube, bench, seed), 1)} mm</strong>
            </figcaption>
          </figure>
        ) : (
          <p className="osm-reading" aria-live="polite">
            <span>Balance reads</span>
            <strong className="num">{out ? `${formatValue(mass, 2)} g` : "0.00 g"}</strong>
            {feel && out && <em>{feel}</em>}
          </p>
        )}

        <div className="lab-controls__row">
          {stage === "cut" && (
            <button type="button" className="btn btn--primary" onClick={putIn}>
              <ArrowDown size={18} aria-hidden /> Write the mass, then put it in
            </button>
          )}
          {stage === "in" && !over && (
            <button type="button" className="btn btn--primary" disabled={!allIn || waiting} onClick={wait}>
              <Clock size={18} weight="fill" aria-hidden /> {waiting ? `${Math.round(minutes)} minutes` : `Leave for ${bench.minutes} minutes`}
            </button>
          )}
          {stage === "in" && over && (
            <button type="button" className="btn btn--primary" onClick={() => move("wet")}>
              <Hand size={18} weight="fill" aria-hidden /> Take the strip out
            </button>
          )}
          {(stage === "wet" || stage === "dry") && (
            <>
              <button type="button" className={`btn ${stage === "wet" ? "btn--primary" : "btn--secondary"}`} disabled={stage === "dry"} onClick={() => move("dry")}>
                {stage === "dry" ? "Blotted dry" : "Blot it dry"}
              </button>
              <button type="button" className={`btn ${stage === "dry" ? "btn--primary" : "btn--secondary"}`} onClick={write}>
                <ArrowDown size={18} aria-hidden /> Write the mass in the table
              </button>
            </>
          )}
          {onRule && (
            <button type="button" className="btn btn--primary" onClick={writeLength}>
              <ArrowDown size={18} aria-hidden /> Write the length down
            </button>
          )}
          {stage === "written" && (
            <button type="button" className="btn btn--secondary" onClick={() => move("wet")}>
              {measured ? "Weigh and measure this strip again" : "Weigh this strip again"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
