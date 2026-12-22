"use client";

import { useState } from "react";
import { CheckCircle, Minus, Plus, WarningCircle } from "@phosphor-icons/react";
import type { NamingCheck } from "@/lib/domain/labs/naming";
import { MAX_ANALYSIS_TRIES } from "@/lib/domain/labs/tries";
import type { NamingPart } from "@/lib/domain/labs/types";
import { ANIONS, CATIONS, formulaOf, ION_INFO, type Anion, type Cation } from "@/lib/domain/simulations/salt-analysis/ions";

interface Props {
  bottle: string;
  results: Partial<Record<NamingPart, NamingCheck>>;
  pending: NamingPart | null;
  onCheck: (part: NamingPart, value: string) => void;
}

export function namingSettled(result: NamingCheck | undefined): boolean {
  return Boolean(result && (result.ok || result.tries >= MAX_ANALYSIS_TRIES));
}

/** Name the unknown from the notebook: its positive ion, its negative ion, then the formula with the charges balanced. */
export function NamingPanel({ bottle, results, pending, onCheck }: Props) {
  // The formula is built from the right ions, so a slip in naming is not punished twice.
  const cation = idFrom(CATIONS, results.cation);
  const anion = idFrom(ANIONS, results.anion);
  return (
    <ol className="lab-analysis">
      <Part letter="a" part="cation" title={`The positive ion in salt ${bottle}`} result={results.cation} pending={pending} onCheck={onCheck} choices={CATIONS} />
      <Part letter="b" part="anion" title={`The negative ion in salt ${bottle}`} result={results.anion} pending={pending} onCheck={onCheck} choices={ANIONS} />
      <li className="lab-calc" data-state={state(results.formula)}>
        <span className="lab-calc__num" aria-hidden>c</span>
        <div className="lab-calc__body">
          <p className="lab-calc__label">The formula of salt {bottle}</p>
          {cation && anion ? (
            <FormulaBuilder cation={cation} anion={anion} result={results.formula} pending={pending === "formula"} onCheck={(v) => onCheck("formula", v)} />
          ) : (
            <p className="lab-calc__hint">Opens once you have named both ions.</p>
          )}
          <Verdict result={results.formula} />
        </div>
      </li>
    </ol>
  );
}

const state = (r: NamingCheck | undefined) => (r ? (r.ok ? "ok" : namingSettled(r) ? "missed" : "retry") : undefined);

function idFrom<T extends Cation | Anion>(ids: readonly T[], result: NamingCheck | undefined): T | null {
  if (!namingSettled(result) || !result?.answer) return null;
  return ids.find((id) => result.answer?.startsWith(ION_INFO[id].symbol)) ?? null;
}

interface PartProps {
  letter: string;
  part: NamingPart;
  title: string;
  result: NamingCheck | undefined;
  pending: NamingPart | null;
  choices: ReadonlyArray<Cation | Anion>;
  onCheck: (part: NamingPart, value: string) => void;
}

function Part({ letter, part, title, result, pending, choices, onCheck }: PartProps) {
  const [value, setValue] = useState<string | null>(result?.value ?? null);
  const settled = namingSettled(result);
  return (
    <li className="lab-calc" data-state={state(result)}>
      <span className="lab-calc__num" aria-hidden>{letter}</span>
      <div className="lab-calc__body">
        <fieldset className="lab-ions" data-many={choices.length > 5 || undefined} disabled={settled}>
          <legend className="lab-calc__label">{title}</legend>
          {choices.map((id) => (
            <label key={id} className="lab-ion" data-chosen={value === id || undefined}>
              <input type="radio" name={`name-${part}`} checked={value === id} onChange={() => setValue(id)} />
              <strong>{ION_INFO[id].symbol}</strong>
              <span>{ION_INFO[id].name}</span>
            </label>
          ))}
        </fieldset>
        {!settled && (
          <button type="button" className="btn btn--secondary" disabled={!value || pending === part || value === result?.value} onClick={() => value && onCheck(part, value)}>
            {pending === part ? "Checking…" : result ? "Try again" : "Check"}
          </button>
        )}
        <Verdict result={result} />
      </div>
    </li>
  );
}

function FormulaBuilder({ cation, anion, result, pending, onCheck }: { cation: Cation; anion: Anion; result: NamingCheck | undefined; pending: boolean; onCheck: (value: string) => void }) {
  const [counts, setCounts] = useState(() => {
    const [cations = 1, anions = 1] = (result?.value ?? "1:1").split(":").map(Number);
    return { cations, anions };
  });
  const settled = namingSettled(result);
  const value = `${counts.cations}:${counts.anions}`;
  return (
    <>
      <p className="lab-calc__hint">Set how many of each ion make the charges balance.</p>
      <div className="lab-formula">
        <Stepper label={ION_INFO[cation].symbol} value={counts.cations} disabled={settled} onChange={(cations) => setCounts((c) => ({ ...c, cations }))} />
        <Stepper label={ION_INFO[anion].symbol} value={counts.anions} disabled={settled} onChange={(anions) => setCounts((c) => ({ ...c, anions }))} />
        <output className="lab-formula__out">{formulaOf({ cation, anion }, counts)}</output>
      </div>
      {!settled && (
        <button type="button" className="btn btn--secondary" disabled={pending || value === result?.value} onClick={() => onCheck(value)}>
          {pending ? "Checking…" : result ? "Try again" : "Check"}
        </button>
      )}
    </>
  );
}

function Stepper({ label, value, disabled, onChange }: { label: string; value: number; disabled: boolean; onChange: (value: number) => void }) {
  return (
    <div className="lab-stepper" role="group" aria-label={`Number of ${label}`}>
      <button type="button" aria-label={`One fewer ${label}`} disabled={disabled || value <= 1} onClick={() => onChange(value - 1)}>
        <Minus size={16} weight="bold" aria-hidden />
      </button>
      <span aria-live="polite">
        <strong className="num">{value}</strong> × {label}
      </span>
      <button type="button" aria-label={`One more ${label}`} disabled={disabled || value >= 4} onClick={() => onChange(value + 1)}>
        <Plus size={16} weight="bold" aria-hidden />
      </button>
    </div>
  );
}

function Verdict({ result }: { result: NamingCheck | undefined }) {
  return (
    <div aria-live="polite">
      {result && (
        <p className={`lab-verdict ${result.ok ? "is-ok" : namingSettled(result) ? "is-missed" : "is-retry"}`}>
          {result.ok ? <CheckCircle size={18} weight="fill" aria-hidden /> : <WarningCircle size={18} weight="fill" aria-hidden />}
          <span>
            {result.reason}
            {result.answer && <span className="lab-verdict__ref">In the bottle: <strong>{result.answer}</strong></span>}
          </span>
        </p>
      )}
    </div>
  );
}
