"use client";

import Link from "next/link";
import type { Route } from "next";
import { ArrowCounterClockwise, ArrowRight, Flask } from "@phosphor-icons/react";
import { LAB_PASS_PERCENT, PART_WEIGHTS } from "@/lib/domain/labs/state";
import type { LabFinish } from "../server/lab-actions";

interface Props {
  finish: LabFinish;
  observation?: boolean;
  subtopicNames: string[];
  practiceHref: string | null;
  backHref: string;
  backLabel: string;
  onAgain: () => void;
}

/** The marked experiment: the whole mark, how each part earned it, and what it did for mastery. */
export function LabSummary({ finish, observation, subtopicNames, practiceHref, backHref, backLabel, onAgain }: Props) {
  const parts = [
    { name: observation ? "Tests, observations and inferences" : "Readings", weight: PART_WEIGHTS.readings, got: finish.readings.ok, of: finish.readings.total, unit: observation ? "marks" : "cells right" },
    { name: observation ? "Naming the salt" : "Graph and working", weight: PART_WEIGHTS.analysis, got: finish.analysis.earned, of: finish.analysis.outOf, unit: observation ? "marks" : "values" },
    { name: "Conclusion", weight: PART_WEIGHTS.conclusion, got: finish.conclusion.marks, of: finish.conclusion.outOf, unit: "marks" },
  ];
  return (
    <section className="lab-summary" aria-labelledby="lab-summary-title">
      <div className="lab-summary__score" data-passed={finish.passed || undefined}>
        <Flask size={28} weight="duotone" aria-hidden />
        <p className="lab-summary__pct num">{finish.percent}%</p>
        <p className="lab-summary__label">for the whole experiment</p>
      </div>
      <div className="lab-summary__body">
        <h2 id="lab-summary-title">{finish.passed ? "A sound practical." : "Saved. Worth another go."}</h2>
        <p className="lab-summary__lead">
          {finish.passed
            ? `This counts as a strong piece of evidence for ${list(subtopicNames)}.`
            : `It counts towards ${list(subtopicNames)}, but under ${LAB_PASS_PERCENT}% it shows as not yet secure. A new attempt gives you a fresh bench and new readings.`}
        </p>
        <ul className="lab-summary__parts">
          {parts.map((p) => (
            <li key={p.name}>
              <span className="lab-summary__part">
                {p.name} <small>{Math.round(p.weight * 100)}% of the mark</small>
              </span>
              <span className="progress-bar progress-bar--thin" aria-hidden>
                <span className="progress-bar__fill" style={{ width: `${p.of ? (100 * p.got) / p.of : 0}%` }} />
              </span>
              <span className="num lab-summary__got">
                {p.got} of {p.of} {p.unit}
              </span>
            </li>
          ))}
        </ul>
        <div className="lab-summary__actions">
          {practiceHref && (
            <Link className="btn btn--primary" href={practiceHref as Route}>
              Practise the questions <ArrowRight size={18} aria-hidden />
            </Link>
          )}
          <button type="button" className="btn btn--secondary" onClick={onAgain}>
            <ArrowCounterClockwise size={18} aria-hidden /> Do it again with new readings
          </button>
          <Link className="btn btn--ghost" href={backHref as Route}>
            {backLabel}
          </Link>
        </div>
      </div>
    </section>
  );
}

function list(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "this topic";
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
