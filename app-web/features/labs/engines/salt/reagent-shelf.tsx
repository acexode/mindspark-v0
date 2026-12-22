"use client";

import { Check } from "@phosphor-icons/react";
import type { TestId } from "@/lib/domain/simulations/salt-analysis/reactions";
import { TEST_WORDS, testName, type BariumReagent } from "@/lib/domain/simulations/salt-analysis/words";
import { Burner } from "./burner";
import { chem } from "./test-tube";

interface Props {
  tests: readonly TestId[];
  barium: BariumReagent;
  active: TestId | null;
  written: ReadonlySet<TestId>;
  /** Tests that need the solution made first. */
  locked: (test: TestId) => boolean;
  busy: boolean;
  onPick: (test: TestId) => void;
}

/** The reagents and tests laid out for the practical, on a shelf. */
export function ReagentShelf({ tests, barium, active, written, locked, busy, onPick }: Props) {
  return (
    <div className="salt-shelf" role="group" aria-label="Reagents and tests">
      {tests.map((test) => (
        <button key={test} type="button" className="salt-shelf__item" aria-pressed={active === test} disabled={busy} data-locked={locked(test) || undefined} onClick={() => onPick(test)} title={testName(test, barium)}>
          <svg viewBox="0 0 56 64" aria-hidden="true">
            <Bottle test={test} />
          </svg>
          <span className="salt-shelf__name">
            {test === "barium" && barium === "nitrate" ? "Ba(NO₃)₂" : TEST_WORDS[test].short}
            <span className="sr-only">{`. ${testName(test, barium)}${written.has(test) ? ", in your notebook" : ""}`}</span>
          </span>
          {written.has(test) && (
            <span className="salt-shelf__tick" aria-hidden>
              <Check size={11} weight="bold" />
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

function Bottle({ test }: { test: TestId }) {
  if (test === "heat" || test === "flame") {
    return (
      <g transform="translate(28 34) scale(.33)">
        <Burner lit tint={test === "flame" ? "flame-cu" : null} />
      </g>
    );
  }
  if (test === "water") {
    return (
      <g>
        <path d="M16 26 Q16 20 22 20 H34 Q40 20 40 26 V58 Q40 62 36 62 H20 Q16 62 16 58 Z" className="salt-jar" />
        <path d="M18 34 H38 V57 Q38 60 35 60 H21 Q18 60 18 57 Z" fill={chem("clear")} />
        <path d="M22 20 V14 H34 V20 Z" className="salt-teat" />
        <path d="M28 14 V8 Q28 4 34 4 L50 12" className="salt-delivery" />
      </g>
    );
  }
  const brown = test === "silver"; // silver nitrate is kept in brown glass, out of the light
  return (
    <g>
      <path d="M17 30 Q17 24 23 22 V16 H33 V22 Q39 24 39 30 V58 Q39 62 35 62 H21 Q17 62 17 58 Z" className={brown ? "salt-jar salt-jar--brown" : "salt-jar"} />
      {!brown && <path d="M19 32 H37 V57 Q37 60 34 60 H22 Q19 60 19 57 Z" fill={chem(test === "ring" ? "fe2" : "clear")} />}
      <rect x="19" y="37" width="18" height="14" rx="1.5" className="salt-label" />
      <path d="M22 42 H34 M22 46 H30" className="salt-label__line" />
      <path d="M23 17 H33 L32 12 Q34 6 28 2 Q22 6 24 12 Z" className="salt-teat" />
    </g>
  );
}
