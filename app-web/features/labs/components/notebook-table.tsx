"use client";

import { CheckCircle, Trash, WarningCircle } from "@phosphor-icons/react";
import type { ReadingsCheck, TestRecord } from "@/lib/domain/labs/types";
import { INFERENCES, OBSERVATIONS, phraseText, stepWords, type BariumReagent } from "@/lib/domain/simulations/salt-analysis/words";

interface Props {
  records: TestRecord[];
  barium: BariumReagent;
  check: ReadingsCheck | null;
  stale: boolean;
  pending: boolean;
  onRemove: (step: TestRecord["step"]) => void;
  onCheck: () => void;
}

/** The practical notebook as WAEC wants it: Test, Observation, Inference, one line per step. */
export function NotebookTable({ records, barium, check, stale, pending, onRemove, onCheck }: Props) {
  const verdicts = check && !stale ? check : null;
  return (
    <div className="lab-table lab-notebook" data-stale={(stale && records.length > 0) || undefined}>
      <div className="lab-table__scroll">
        <table>
          <caption className="lab-notebook__title">My notebook</caption>
          <thead>
            <tr>
              <th scope="col">Test</th>
              <th scope="col">Observation</th>
              <th scope="col">Inference</th>
              <th scope="col"><span className="sr-only">Remove</span></th>
            </tr>
          </thead>
          <tbody>
            {records.length === 0 && (
              <tr>
                <td colSpan={4} className="lab-notebook__empty">Nothing written yet. Each step you write up goes on its own line here.</td>
              </tr>
            )}
            {records.map((r, i) => {
              const cells = verdicts?.rows[i]?.cells;
              return (
                <tr key={r.step}>
                  <th scope="row">{stepWords(r.step, barium).record}</th>
                  <Cell label="Observation" text={phraseText(OBSERVATIONS[r.step], r.observation ?? "")} verdict={cells?.observation} />
                  <Cell label="Inference" text={phraseText(INFERENCES[r.step], r.inference ?? "")} verdict={cells?.inference} />
                  <td className="lab-notebook__remove">
                    <button type="button" className="icon-btn" aria-label={`Take out: ${stepWords(r.step, barium).record}`} onClick={() => onRemove(r.step)}>
                      <Trash size={16} aria-hidden />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {verdicts && verdicts.problems.length > 0 && (
        <ul className="lab-table__reasons lab-notebook__next" aria-label="What to do next">
          {verdicts.problems.map((p) => (
            <li key={p} className="is-table">
              <WarningCircle size={16} weight="fill" aria-hidden />
              {p}
            </li>
          ))}
        </ul>
      )}
      {verdicts?.complete && (
        <p className="lab-ok" role="status">
          <CheckCircle size={18} weight="fill" aria-hidden /> Every line holds, and together they leave one positive and one negative ion.
        </p>
      )}
      <div className="lab-table__actions">
        <button type="button" className="btn btn--primary" onClick={onCheck} disabled={pending || records.length === 0}>
          {pending ? "Checking…" : verdicts ? "Check again" : "Check my notebook"}
        </button>
        <span className="lab-table__note">Right first time earns full marks for a line. A line put right after a check earns half.</span>
      </div>
    </div>
  );
}

function Cell({ label, text, verdict }: { label: string; text: string; verdict?: { ok: boolean; reason?: string } }) {
  return (
    <td data-label={label} data-state={verdict ? (verdict.ok ? "ok" : "bad") : undefined}>
      <span className="lab-notebook__text">
        {verdict && (verdict.ok ? <CheckCircle size={16} weight="fill" aria-label="Right" /> : <WarningCircle size={16} weight="fill" aria-label="Not right" />)}
        {text}
      </span>
      {verdict && !verdict.ok && <span className="lab-notebook__why">{verdict.reason}</span>}
    </td>
  );
}
