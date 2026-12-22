"use client";

import { useState } from "react";
import { ArrowClockwise, Eye, Play } from "@phosphor-icons/react";
import type { SaltSetup } from "@/lib/content/lab-setups";
import type { TestRecord } from "@/lib/domain/labs/types";
import type { Salt } from "@/lib/domain/simulations/salt-analysis/ions";
import { blocked, solutionReady, stepsOf, testOf, type StepId, type TestId } from "@/lib/domain/simulations/salt-analysis/reactions";
import { stepWords, TEST_WORDS, testName } from "@/lib/domain/simulations/salt-analysis/words";
import { useFrameLoop, useReducedMotion } from "../../use-lab-motion";
import { describeStep } from "./describe";
import { EMPTY, freshTube, lookAfter, lookNow } from "./look";
import { ReagentShelf } from "./reagent-shelf";
import { SaltApparatus } from "./salt-apparatus";
import { WriteUp } from "./write-up";

interface Props {
  salt: Salt;
  setup: SaltSetup;
  notebook: readonly TestRecord[];
  onWrite: (record: TestRecord) => void;
}

/** Seconds each step takes on the bench. */
const seconds = (step: StepId) => (testOf(step) === "heat" ? 3.6 : step.endsWith("warm") || step === "acid.limewater" ? 3.4 : 2.8);

/** Choose a reagent, do each step on a fresh portion of the unknown, watch the tube, and write down what it shows. */
export function SaltBench({ salt, setup, notebook, onWrite }: Props) {
  const reduced = useReducedMotion();
  const [done, setDone] = useState<StepId[]>(() => notebook.map((r) => r.step));
  const [test, setTest] = useState<TestId>("water");
  const [step, setStep] = useState<StepId | null>(null);
  const [p, setP] = useState(1);
  const [words, setWords] = useState(false);
  const running = step !== null && p < 1;

  const finished = (id: StepId) => setDone((d) => (d.includes(id) ? d : [...d, id]));
  useFrameLoop(running, (dt) => {
    if (!step) return;
    const next = Math.min(1, p + dt / seconds(step));
    setP(next);
    if (next >= 1) finished(step);
  });

  const doneSet = new Set(done);
  const steps = stepsOf(test, salt, doneSet);
  const ofTest = (id: TestId) => done.filter((s) => testOf(s) === id);
  /** The tube before a step: what the earlier steps of the same test left. */
  const tubeBefore = (id: StepId) => {
    const earlier = steps.slice(0, steps.indexOf(id)).filter((s) => doneSet.has(s));
    return earlier.length ? lookNow(earlier, salt) : freshTube(test, salt);
  };

  const run = (id: StepId) => {
    setStep(id);
    if (reduced) {
      setP(1);
      finished(id);
    } else setP(0);
  };

  const pick = (id: TestId) => {
    setTest(id);
    const last = ofTest(id).at(-1) ?? null;
    setStep(last);
    setP(1);
  };

  const before = step ? tubeBefore(step) : freshTube(test, salt);
  const after = step ? lookAfter(step, salt, before) : before;
  const saved = step ? (notebook.find((r) => r.step === step) ?? null) : null;
  const rack = setup.tests.filter((t) => t !== "flame" && t !== test && ofTest(t).length > 0).map((t) => ({ key: t, look: lookNow(ofTest(t), salt) }));
  const next = steps.find((s) => !doneSet.has(s));
  const barrier = next ? blocked(next, salt, doneSet) : null;
  const ready = solutionReady(doneSet, salt);
  const needsSolution = (t: TestId) => !ready && !["water", "flame", "heat"].includes(t);
  const seen = step && p >= 1 ? describeStep(step, salt) : "";

  return (
    <div className="salt-lab">
      <ReagentShelf tests={setup.tests} barium={setup.barium} active={test} written={new Set(notebook.map((r) => testOf(r.step)))} locked={needsSolution} busy={running} onPick={pick} />

      <div className="lab-bench salt-bench">
        <figure className="lab-apparatus salt-figure">
          <SaltApparatus salt={salt} letter={setup.bottle} step={step} p={p} before={needsSolution(test) ? EMPTY : before} after={after} rack={rack} slots={setup.tests.filter((t) => t !== "flame").length - 1} />
          <figcaption>
            <button type="button" className="btn btn--ghost btn--sm" aria-pressed={words} onClick={() => setWords((w) => !w)}>
              <Eye size={16} aria-hidden /> {words ? "Hide the words" : "Describe it in words"}
            </button>
            {words && <span className="salt-figure__words">{seen || "Do a step, then read here what happens in the tube."}</span>}
          </figcaption>
          <p className="sr-only" aria-live="polite">{seen}</p>
        </figure>

        <div className="lab-controls salt-panel">
          <div className="salt-panel__head">
            <h3>{testName(test, setup.barium)}</h3>
            <p>{barrier && !steps.some((s) => doneSet.has(s)) ? barrier : `On a fresh portion of ${TEST_WORDS[test].sample}.`}</p>
          </div>
          <ol className="salt-steps">
            {steps.map((id) => {
              const isDone = doneSet.has(id);
              return (
                <li key={id}>
                  <button type="button" className="salt-step" data-state={step === id ? "current" : isDone ? "done" : "todo"} disabled={running || (!isDone && blocked(id, salt, doneSet) !== null)} onClick={() => run(id)}>
                    {isDone ? <ArrowClockwise size={16} weight="bold" aria-hidden /> : <Play size={14} weight="fill" aria-hidden />}
                    {stepWords(id, setup.barium).action}
                    {isDone && <span className="sr-only"> (done; watch it again)</span>}
                  </button>
                </li>
              );
            })}
          </ol>
          {step && p >= 1 ? (
            <WriteUp key={`${step}-${saved ? "s" : "n"}`} step={step} saved={saved} onWrite={onWrite} />
          ) : (
            <p className="salt-wait">{running ? "Watch the tube." : needsSolution(test) ? "Start with distilled water, on the left of the shelf." : "Do the first step and watch the tube."}</p>
          )}
        </div>
      </div>
    </div>
  );
}
