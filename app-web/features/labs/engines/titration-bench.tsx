"use client";

import { useState } from "react";
import { ArrowCounterClockwise, ArrowDown, Drop } from "@phosphor-icons/react";
import {
  buretteReading,
  DROP_VOLUME,
  flaskPhase,
  INDICATOR_COLOURS,
  initialReading,
  runEndpoint,
  type TitrationBench as Bench,
} from "@/lib/domain/simulations/titration/model";
import { roundTo } from "@/lib/domain/simulations/random";
import { formatValue, useFrameLoop, useReducedMotion } from "../use-lab-motion";
import { BuretteLoupe } from "./burette-loupe";
import { TitrationApparatus } from "./titration-apparatus";

interface Props {
  bench: Bench;
  seed: number;
  runLabels: string[];
  acidName: string;
  baseName: string;
  onRecord: (values: Record<string, number>, row: number) => void;
}

/** cm³ per second with the tap fully open. */
const STREAM_RATE = 2.4;

const COLOUR_WORDS: Record<string, string> = { yellow: "yellow", orange: "orange", red: "red", pink: "pink", colourless: "colourless" };

/** Run acid from the burette into the flask, watch for the colour change, read the burette, refill, repeat. */
export function TitrationBench({ bench, seed, runLabels, acidName, baseName, onRecord }: Props) {
  const reduced = useReducedMotion();
  const [run, setRun] = useState(0);
  const [added, setAdded] = useState(0);
  const [tapOpen, setTapOpen] = useState(false);
  const [drops, setDrops] = useState(0);
  const [recorded, setRecorded] = useState<number[]>([]);

  const initial = initialReading(seed, run);
  const endpoint = runEndpoint(bench, seed, run);
  const phase = flaskPhase(added, endpoint);
  const colour = INDICATOR_COLOURS[bench.indicator][phase];
  const reading = buretteReading(initial, added);
  const room = bench.capacity - initial;
  const done = recorded.includes(run);

  useFrameLoop(tapOpen, (dt) => {
    const next = Math.min(room, added + STREAM_RATE * dt);
    setAdded(next);
    if (next >= room) setTapOpen(false);
  });

  const add = (volume: number) => {
    setAdded((a) => roundTo(Math.min(room, a + volume), 2));
    setDrops((d) => d + 1);
  };

  const record = () => {
    setTapOpen(false);
    onRecord({ final: reading, initial }, run);
    setRecorded((r) => [...r, run]);
  };

  const refill = () => {
    setTapOpen(false);
    setAdded(0);
    setDrops(0);
    setRun((r) => Math.min(runLabels.length - 1, r + 1));
  };

  const lastRun = run >= runLabels.length - 1;
  return (
    <div className="lab-bench lab-bench--titration">
      <figure className="lab-apparatus">
        <TitrationApparatus
          capacity={bench.capacity}
          level={initial + added}
          phase={phase}
          colour={colour}
          tapOpen={tapOpen}
          dropKey={drops}
          flash={phase === "near" && !reduced && drops > 0}
          onTap={() => !done && !reduced && setTapOpen((o) => !o)}
        />
        <figcaption className="sr-only">
          A burette of {acidName} over a conical flask of {baseName} with indicator. The flask is {COLOUR_WORDS[colour]}.
        </figcaption>
      </figure>

      <div className="lab-controls">
        <p className="lab-run">
          <span className="lab-run__label">{runLabels[run]} titration</span>
          <span className="lab-run__flask" data-colour={colour}>
            Flask: {COLOUR_WORDS[colour]}
          </span>
        </p>

        <BuretteLoupe reading={reading} />

        <div className="lab-controls__row">
          {reduced ? (
            <>
              <button type="button" className="btn btn--secondary" disabled={done} onClick={() => add(5)}>+ 5.00 cm³</button>
              <button type="button" className="btn btn--secondary" disabled={done} onClick={() => add(1)}>+ 1.00 cm³</button>
            </>
          ) : (
            <button type="button" className={`btn ${tapOpen ? "btn--primary" : "btn--secondary"}`} aria-pressed={tapOpen} disabled={done} onClick={() => setTapOpen((o) => !o)}>
              {tapOpen ? "Close the tap" : "Open the tap"}
            </button>
          )}
          <button type="button" className="btn btn--secondary" disabled={done || tapOpen} onClick={() => add(DROP_VOLUME)}>
            <Drop size={18} weight="fill" aria-hidden /> Add one drop
          </button>
        </div>

        <p className="lab-reading" aria-live="polite">
          {done
            ? `${runLabels[run]} run written in the table.${lastRun ? "" : " Refill the burette for the next run."}`
            : phase === "base"
              ? `Initial reading ${formatValue(initial, 2)} cm³. Run the acid in and swirl; watch the flask.`
              : phase === "near"
                ? "A flash of colour where the acid lands that fades as you swirl: you are close. Go a drop at a time."
                : phase === "end"
                  ? "The colour has changed and stays when you swirl: this is the end point. Read the burette."
                  : "Well past the end point. Record this run, then go more carefully next time."}
        </p>

        <div className="lab-controls__row">
          <button type="button" className="btn btn--primary" disabled={done || added === 0} onClick={record}>
            <ArrowDown size={18} aria-hidden /> Write this run in the table
          </button>
          {done && !lastRun && (
            <button type="button" className="btn btn--secondary" onClick={refill}>
              <ArrowCounterClockwise size={18} aria-hidden /> Refill for the {runLabels[run + 1]} run
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
