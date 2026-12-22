import { Lightning, ShieldCheck } from "@phosphor-icons/react";
import { GEARS, type Gear } from "@/lib/domain/arena/types";
import { GEAR_WORDS } from "./types";

/** Shown between questions when there is a charge to spend. Choosing none keeps it for later. */
export function GearPicker({ ready, chosen, nextWorth, onChoose }: { ready: number; chosen: Gear | null; nextWorth?: number; onChoose: (gear: Gear | null) => void }) {
  return (
    <fieldset className="bo-gear">
      <legend>
        {ready === 1 ? "Your gear is charged." : "You have two charges."} Use it on the next question{nextWorth === 2 ? ", a storm round worth double" : ""}, or save it.
      </legend>
      <div className="bo-gear__cards">
        {GEARS.map((g) => {
          const Icon = g === "inverter" ? ShieldCheck : Lightning;
          return (
            <button key={g} type="button" className="bo-gear__card" data-gear={g} aria-pressed={chosen === g} onClick={() => onChoose(chosen === g ? null : g)}>
              <Icon size={26} weight="fill" aria-hidden="true" />
              <span>
                <b>{GEAR_WORDS[g].name}</b>
                <small>{GEAR_WORDS[g].does}</small>
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
