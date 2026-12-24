"use client";

import { useId, type ReactNode } from "react";
import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import type { RangeSetting } from "@/lib/domain/labs/engines";
import { formatValue } from "../use-lab-motion";

interface Props {
  label: ReactNode;
  /** What is being moved, for the two small buttons: "screen distance". */
  name: string;
  value: number;
  range: RangeSetting;
  unit?: string;
  hint?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

/** A slider with a button at each end for the last small step, for places that have to be found to a millimetre. */
export function FineSlide({ label, name, value, range, unit = "cm", hint, disabled, onChange }: Props) {
  const id = useId();
  return (
    <div className="lab-slider">
      <label className="lab-slider__head" htmlFor={id}>
        <span>{label}</span>
        <output className="num">{formatValue(value, 1)} {unit}</output>
      </label>
      <div className="opt-slide">
        <button type="button" aria-label={`Smaller ${name}`} disabled={disabled || value <= range.min} onClick={() => onChange(value - range.step)}>
          <CaretLeft size={16} weight="bold" aria-hidden />
        </button>
        <input id={id} type="range" min={range.min} max={range.max} step={range.step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} />
        <button type="button" aria-label={`Larger ${name}`} disabled={disabled || value >= range.max} onClick={() => onChange(value + range.step)}>
          <CaretRight size={16} weight="bold" aria-hidden />
        </button>
      </div>
      {hint && <span className="lab-slider__hint">{hint}</span>}
    </div>
  );
}
