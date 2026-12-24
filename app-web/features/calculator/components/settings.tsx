"use client";

import type { AngleMode } from "@/lib/domain/calculator/types";

const ANGLES: Array<{ id: AngleMode; label: string; name: string }> = [
  { id: "deg", label: "Deg", name: "Angles in degrees" },
  { id: "rad", label: "Rad", name: "Angles in radians" },
];

/** Degrees or radians, both always in sight: the wrong one is the commonest slip there is. */
export function AngleSwitch({ mode, onMode }: { mode: AngleMode; onMode(mode: AngleMode): void }) {
  return (
    <div className="cal-switch" role="group" aria-label="Angles">
      {ANGLES.map((m) => (
        <button key={m.id} type="button" aria-pressed={mode === m.id} aria-label={m.name} title={m.name} onPointerDown={(e) => e.preventDefault()} onClick={() => onMode(m.id)}>
          {m.label}
        </button>
      ))}
    </div>
  );
}

/** Which part of an inequality to shade: the answer, or everything but, as some exam questions ask. */
export function ShadeSwitch({ unwanted, onChange }: { unwanted: boolean; onChange(unwanted: boolean): void }) {
  return (
    <div className="cal-shade">
      <span id="cal-shade">Shade</span>
      <div className="cal-switch" role="group" aria-labelledby="cal-shade">
        {[false, true].map((yes) => (
          <button key={String(yes)} type="button" aria-pressed={unwanted === yes} title={yes ? "Shade the part you don't want and leave the answer clear" : "Shade the part that makes it true"} onPointerDown={(e) => e.preventDefault()} onClick={() => onChange(yes)}>
            {yes ? "What I don't want" : "The answer"}
          </button>
        ))}
      </div>
    </div>
  );
}

interface PickProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<{ id: T; name: string }>;
  onPick(id: T): void;
  className?: string;
}
/** A short list to choose from. The focus goes back to the calculator, so the next key typed is a number again. */
export function Pick<T extends string>({ label, value, options, onPick, className = "cal-pick" }: PickProps<T>) {
  return (
    <select
      className={className}
      aria-label={label}
      value={value}
      onChange={(e) => {
        onPick(e.target.value as T);
        e.target.closest<HTMLElement>(".cal")?.focus({ preventScroll: true });
      }}
    >
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))}
    </select>
  );
}
