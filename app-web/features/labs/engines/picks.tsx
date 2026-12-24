"use client";

import { useId, type ReactNode } from "react";

interface Props<T extends string | number> {
  legend: ReactNode;
  options: readonly { value: T; label: ReactNode }[];
  value: T;
  disabled?: boolean;
  onChange: (value: T) => void;
}

/** One of a few set values on a bench: a resistance, a mass, a mixture. */
export function Picks<T extends string | number>({ legend, options, value, disabled, onChange }: Props<T>) {
  const name = useId();
  return (
    <fieldset className="lab-picks" disabled={disabled}>
      <legend>{legend}</legend>
      <div>
        {options.map((o) => (
          <label key={o.value} data-chosen={o.value === value || undefined}>
            <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span className="num">{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
