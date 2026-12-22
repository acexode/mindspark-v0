"use client";

import { ArrowDown, ArrowUp } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { PublicStage } from "@/lib/domain/challenges/public";

/**
 * The answer controls for each kind of stage. Each is controlled: the stage card holds the draft and sends it to
 * the server. Everything works with a keyboard: options are radios and checkboxes, an order moves with buttons.
 */
export type Draft =
  | { kind: "numeric"; value: string; unit: string }
  | { kind: "mcq"; optionId: string }
  | { kind: "order"; order: string[] }
  | { kind: "short"; text: string }
  | { kind: "choice"; optionId: string; reasonIds: string[] };

export function emptyDraft(stage: PublicStage): Draft {
  switch (stage.kind) {
    case "numeric":
      return { kind: "numeric", value: "", unit: stage.units.length === 1 ? stage.units[0].id : "" };
    case "mcq":
      return { kind: "mcq", optionId: "" };
    case "order":
      return { kind: "order", order: stage.items.map((i) => i.id) };
    case "short":
      return { kind: "short", text: "" };
    case "choice":
      return { kind: "choice", optionId: "", reasonIds: [] };
  }
}

export function draftReady(draft: Draft, stage: PublicStage): boolean {
  switch (draft.kind) {
    case "numeric":
      return draft.value.trim() !== "" && draft.unit !== "";
    case "mcq":
      return draft.optionId !== "";
    case "order":
      return true;
    case "short":
      return draft.text.trim().split(/\s+/).length >= 6;
    case "choice":
      return draft.optionId !== "" && stage.kind === "choice" && draft.reasonIds.length === stage.pickReasons;
  }
}

interface Props {
  stage: PublicStage;
  draft: Draft;
  disabled: boolean;
  onChange: (draft: Draft) => void;
}

export function StageInput({ stage, draft, disabled, onChange }: Props) {
  const name = `chl-${stage.id}`;
  if (stage.kind === "numeric" && draft.kind === "numeric") {
    const fixed = stage.units.length === 1;
    return (
      <div className="chl-numeric">
        <label className="sr-only" htmlFor={`${name}-value`}>
          Your answer
        </label>
        <input
          id={`${name}-value`}
          className="input chl-numeric__value num"
          inputMode="decimal"
          autoComplete="off"
          placeholder="Your answer"
          value={draft.value}
          disabled={disabled}
          onChange={(e) => onChange({ ...draft, value: e.target.value })}
        />
        {fixed ? (
          stage.units[0].label && <span className="chl-numeric__unit">{stage.units[0].label}</span>
        ) : (
          <>
            <label className="sr-only" htmlFor={`${name}-unit`}>
              Unit
            </label>
            <select id={`${name}-unit`} className="select chl-numeric__select" value={draft.unit} disabled={disabled} onChange={(e) => onChange({ ...draft, unit: e.target.value })}>
              <option value="" disabled>
                Unit
              </option>
              {stage.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </select>
          </>
        )}
      </div>
    );
  }

  if (stage.kind === "mcq" && draft.kind === "mcq") {
    return (
      <fieldset className="chl-options" disabled={disabled}>
        <legend className="sr-only">Choose one</legend>
        {stage.options.map((o) => (
          <label key={o.id} className="chl-option" data-chosen={draft.optionId === o.id || undefined}>
            <input type="radio" name={name} value={o.id} checked={draft.optionId === o.id} onChange={() => onChange({ ...draft, optionId: o.id })} />
            <span className="chl-option__letter" aria-hidden>
              {o.id.toUpperCase()}
            </span>
            <span>
              <MathText text={o.text} />
            </span>
          </label>
        ))}
      </fieldset>
    );
  }

  if (stage.kind === "order" && draft.kind === "order") {
    const move = (from: number, to: number) => {
      const next = [...draft.order];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      onChange({ ...draft, order: next });
    };
    return (
      <ol className="chl-order" aria-label="Steps, first to last">
        {draft.order.map((id, i) => {
          const item = stage.items.find((x) => x.id === id);
          return (
            <li key={id} className="chl-order__item">
              <span className="chl-order__num num" aria-hidden>
                {i + 1}
              </span>
              <span className="chl-order__text">
                <MathText text={item?.text ?? ""} />
              </span>
              <span className="chl-order__moves">
                <button type="button" className="btn btn--icon btn--ghost btn--sm" disabled={disabled || i === 0} onClick={() => move(i, i - 1)} aria-label={`Move step ${i + 1} up`}>
                  <ArrowUp size={16} aria-hidden />
                </button>
                <button type="button" className="btn btn--icon btn--ghost btn--sm" disabled={disabled || i === draft.order.length - 1} onClick={() => move(i, i + 1)} aria-label={`Move step ${i + 1} down`}>
                  <ArrowDown size={16} aria-hidden />
                </button>
              </span>
            </li>
          );
        })}
      </ol>
    );
  }

  if (stage.kind === "short" && draft.kind === "short") {
    return (
      <div className="field">
        <label className="sr-only" htmlFor={`${name}-text`}>
          Your answer
        </label>
        <textarea id={`${name}-text`} className="input chl-short" rows={5} maxLength={1500} value={draft.text} disabled={disabled} placeholder="Write a few sentences." onChange={(e) => onChange({ ...draft, text: e.target.value })} />
      </div>
    );
  }

  if (stage.kind === "choice" && draft.kind === "choice") {
    const toggle = (id: string) => {
      const on = draft.reasonIds.includes(id);
      if (!on && draft.reasonIds.length >= stage.pickReasons) return;
      onChange({ ...draft, reasonIds: on ? draft.reasonIds.filter((r) => r !== id) : [...draft.reasonIds, id] });
    };
    return (
      <div className="chl-choice">
        <fieldset className="chl-options" disabled={disabled}>
          <legend className="chl-choice__legend">Your decision</legend>
          {stage.options.map((o) => (
            <label key={o.id} className="chl-option" data-chosen={draft.optionId === o.id || undefined}>
              <input type="radio" name={name} value={o.id} checked={draft.optionId === o.id} onChange={() => onChange({ ...draft, optionId: o.id })} />
              <span className="chl-option__letter" aria-hidden>
                {o.id.toUpperCase()}
              </span>
              <span>
                <MathText text={o.text} />
              </span>
            </label>
          ))}
        </fieldset>
        <fieldset className="chl-reasons" disabled={disabled}>
          <legend className="chl-choice__legend">
            Pick {stage.pickReasons === 1 ? "the reason" : `${stage.pickReasons} reasons`} that back it{" "}
            <span className="num">
              {draft.reasonIds.length} of {stage.pickReasons}
            </span>
          </legend>
          {stage.reasons.map((r) => {
            const on = draft.reasonIds.includes(r.id);
            const full = !on && draft.reasonIds.length >= stage.pickReasons;
            return (
              <label key={r.id} className="chl-reason" data-chosen={on || undefined} data-full={full || undefined}>
                <input type="checkbox" checked={on} disabled={disabled || full} onChange={() => toggle(r.id)} />
                <span className="chl-reason__box" aria-hidden />
                <span>
                  <MathText text={r.text} />
                </span>
              </label>
            );
          })}
        </fieldset>
      </div>
    );
  }
  return null;
}
