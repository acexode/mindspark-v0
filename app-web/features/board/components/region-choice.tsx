"use client";

import { useCurriculum } from "@/components/layout/curriculum-context";
import type { Window } from "@/lib/domain/board/graphs/contour";
import { anyCommon } from "@/lib/domain/board/graphs/points";
import type { Graph } from "@/lib/domain/board/graphs/relation";

interface Props {
  graphs: Graph[];
  window: Window;
  unwanted: boolean;
  onChange(unwanted: boolean): void;
}

/** Which part of the paper to shade: the answer, or everything but. Many WAEC questions ask for the second. */
export function RegionChoice({ graphs, window, unwanted, onChange }: Props) {
  const curriculum = useCurriculum();
  const several = graphs.length > 1;
  const none = several && !anyCommon(graphs, window);
  return (
    <fieldset className="bd-region">
      <legend>Shade</legend>
      <div className="bd-region__choice">
        {[false, true].map((value) => (
          <label key={String(value)} data-shade={value ? "unwanted" : "wanted"}>
            <input type="radio" name="bd-shade" checked={unwanted === value} onChange={() => onChange(value)} />
            <span className="bd-region__swatch" aria-hidden />
            {value ? "What I don't want" : "The answer"}
          </label>
        ))}
      </div>
      <p>
        {none
          ? "No point in view makes all of these true. Zoom out, or check the signs."
          : unwanted
            ? `The part left clear is the answer${several ? ": every point there makes all of them true" : ""}.`
            : several
              ? "The shaded part makes all of them true."
              : `${curriculum === "igcse" ? "An exam question may ask" : "WAEC sometimes asks"} you to shade the part you don't want and leave the answer clear.`}
      </p>
    </fieldset>
  );
}
