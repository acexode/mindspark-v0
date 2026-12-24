"use client";

import { useState } from "react";
import { ArrowDown, ArrowsClockwise, Timer } from "@phosphor-icons/react";
import { readingTimes, thermometer, waterTemperature, type CalorimetryBench as Bench } from "@/lib/domain/simulations/calorimetry/model";
import { formatValue, useFrameLoop, useReducedMotion } from "../../use-lab-motion";
import { MixtureApparatus } from "./mixture-apparatus";
import { ThermometerLoupe } from "./thermometer-loupe";

interface Props {
  bench: Bench;
  seed: number;
  onRecord: (values: Record<string, number>, row: number) => void;
}

/** Seconds on screen to carry the block across, and for the time between two readings to pass. */
const CARRY_SECONDS = 1.5;
const BETWEEN_SECONDS = 2.8;

/**
 * Read the water, drop the hot block in, and read the thermometer each time the clock stops for a reading. `reading` is
 * the reading that is due or on its way; the clock never runs past one that has not been written down.
 */
export function CalorimetryBench({ bench, seed, onRecord }: Props) {
  const reduced = useReducedMotion();
  const times = readingTimes(bench);
  const [reading, setReading] = useState(0);
  const [written, setWritten] = useState(false);
  const [moved, setMoved] = useState(0);
  const [minutes, setMinutes] = useState(0);

  const due = times[reading];
  const carrying = moved > 0 && moved < 1;
  const passing = moved === 1 && minutes < due;
  const waiting = !carrying && !passing;
  const done = written && reading === times.length - 1;

  useFrameLoop(carrying || passing, (dt) => {
    if (carrying) return setMoved((m) => Math.min(1, m + dt / CARRY_SECONDS));
    setMinutes((m) => Math.min(due, m + (dt * bench.every) / BETWEEN_SECONDS));
  });

  const next = (first: boolean) => {
    setReading((r) => r + 1);
    setWritten(false);
    if (reduced) {
      setMoved(1);
      setMinutes(times[reading + 1]);
    } else if (first) setMoved(0.001);
  };
  const write = () => {
    onRecord({ time: due, temperature: thermometer(due, bench, seed) }, reading);
    setWritten(true);
    if (reading > 0 && reading < times.length - 1) next(false);
  };
  const again = () => {
    setReading(0);
    setWritten(false);
    setMoved(0);
    setMinutes(0);
  };

  const shown = waiting ? thermometer(due, bench, seed) : waterTemperature(minutes, bench);
  return (
    <div className="opt-lab">
      <figure className="lab-apparatus">
        <MixtureApparatus moved={moved} water={shown} hot={bench.hot} stirring={passing} />
        <figcaption className="sr-only">
          {moved === 0 ? "A black metal block hangs in boiling water. Beside it is a copper calorimeter of water with a stirrer and a thermometer." : "The block is in the water in the calorimeter, which is being stirred."}
        </figcaption>
      </figure>

      <div className="opt-below">
        <figure className="brg-meter">
          <ThermometerLoupe temperature={shown} />
          <figcaption className="cal-read">
            <span>Thermometer in the calorimeter</span>
            <strong className="num">{waiting ? `${formatValue(shown, 1)} °C` : carrying ? "Moving the block" : moved === 1 && minutes < 1 ? "Rising" : "Stirring"}</strong>
            <span className="sr-only" aria-live="polite">{waiting ? `At ${formatValue(due, 1)} minutes the thermometer reads ${formatValue(shown, 1)} degrees Celsius.` : ""}</span>
          </figcaption>
        </figure>

        <div className="lab-controls">
          <dl className="cal-card">
            <div><dt>Block</dt><dd className="num">{formatValue(bench.block, 1)} g</dd></div>
            <div><dt>Water</dt><dd className="num">{formatValue(bench.water, 1)} g</dd></div>
            <div><dt>Calorimeter and stirrer, copper</dt><dd className="num">{formatValue(bench.calorimeter, 1)} g</dd></div>
            <div><dt>Block in the boiling water</dt><dd className="num">{formatValue(bench.hot, 1)} °C</dd></div>
          </dl>

          <div className="lab-watch" role="timer" aria-live="off">
            <Timer size={20} aria-hidden />
            <span className="lab-watch__time num">{formatValue(minutes, waiting ? 1 : 2)}<small>min</small></span>
            <span className="lab-watch__count">
              Reading <span className="num">{reading + 1}</span> of {times.length}
            </span>
          </div>

          <div className="lab-controls__row">
            {done ? (
              <button type="button" className="btn btn--secondary" onClick={again}>
                <ArrowsClockwise size={18} aria-hidden /> Do it again with fresh water
              </button>
            ) : reading === 0 && written ? (
              <button type="button" className="btn btn--primary" onClick={() => next(true)}>Move the block in and start the clock</button>
            ) : (
              <button type="button" className="btn btn--primary" disabled={!waiting} onClick={write}>
                <ArrowDown size={18} aria-hidden /> {reading === 0 ? "Write the starting temperature" : reading === times.length - 1 ? "Write the last reading" : "Write the reading and stir on"}
              </button>
            )}
          </div>
          <p className="lab-reading">
            {done
              ? "You have every reading. Check the table, then plot the graph."
              : reading === 0
                ? "Read the water before the block goes in. That is your reading at 0 minutes."
                : "The clock runs fast here and stops at each half minute until you have written the reading."}
          </p>
        </div>
      </div>
    </div>
  );
}
