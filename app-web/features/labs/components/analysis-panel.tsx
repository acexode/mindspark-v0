"use client";

import { useState } from "react";
import { CheckCircle, WarningCircle } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { PublicMeasurementLab } from "@/lib/content/lab-schema";
import { MAX_ANALYSIS_TRIES } from "@/lib/domain/labs/analysis";
import type { AnalysisCheck } from "@/lib/domain/labs/types";
import { formatValue, parseCell } from "../use-lab-motion";

interface Props {
  items: PublicMeasurementLab["analysis"];
  results: Record<string, AnalysisCheck>;
  pendingId: string | null;
  onCheck: (id: string, value: number) => void;
}

/** The values worked out from the graph or the table, each checked on the server; a second try earns half. */
export function AnalysisPanel({ items, results, pendingId, onCheck }: Props) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  return (
    <ol className="lab-analysis">
      {items.map((item, i) => {
        const result = results[item.id];
        const settled = Boolean(result && (result.ok || result.tries >= MAX_ANALYSIS_TRIES));
        const draft = drafts[item.id] ?? (result ? String(result.value) : "");
        const submit = () => {
          const value = parseCell(draft);
          if (value === null) {
            setErrors((e) => ({ ...e, [item.id]: "Enter a number, such as 4.05." }));
            return;
          }
          setErrors((e) => ({ ...e, [item.id]: "" }));
          onCheck(item.id, value);
        };
        return (
          <li key={item.id} className="lab-calc" data-state={result ? (result.ok ? "ok" : settled ? "missed" : "retry") : undefined}>
            <span className="lab-calc__num" aria-hidden>{String.fromCharCode(97 + i)}</span>
            <div className="lab-calc__body">
              <label htmlFor={`calc-${item.id}`} className="lab-calc__label">
                <MathText text={item.label} />
              </label>
              <p className="lab-calc__hint">
                <MathText text={item.hint} />
              </p>
              <form
                className="lab-calc__row"
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
              >
                <span className="input-group input-group--trailing lab-calc__input">
                  <input
                    id={`calc-${item.id}`}
                    className="input num"
                    inputMode="decimal"
                    autoComplete="off"
                    value={draft}
                    disabled={settled}
                    aria-describedby={`calc-${item.id}-verdict`}
                    onChange={(e) => setDrafts((d) => ({ ...d, [item.id]: e.target.value }))}
                  />
                  {item.unit && <span className="input-group__trailing">{item.unit}</span>}
                </span>
                {!settled && (
                  <button type="submit" className="btn btn--secondary" disabled={pendingId === item.id}>
                    {pendingId === item.id ? "Checking…" : result ? "Try again" : "Check"}
                  </button>
                )}
              </form>
              <div id={`calc-${item.id}-verdict`} aria-live="polite">
                {errors[item.id] && <p className="lab-verdict is-retry">{errors[item.id]}</p>}
                {result && (
                  <p className={`lab-verdict ${result.ok ? "is-ok" : settled ? "is-missed" : "is-retry"}`}>
                    {result.ok ? <CheckCircle size={18} weight="fill" aria-hidden /> : <WarningCircle size={18} weight="fill" aria-hidden />}
                    <span>
                      <MathText text={result.reason} />
                      {result.reference && (
                        <span className="lab-verdict__ref">
                          {result.reference.basis === "accepted" ? "Accepted value" : "From your own readings"}:{" "}
                          <strong className="num">
                            {formatValue(result.reference.value, item.decimals)} {item.unit}
                          </strong>
                        </span>
                      )}
                    </span>
                  </p>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
