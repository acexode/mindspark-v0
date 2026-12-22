"use client";

import { useEffect, useState } from "react";
import { PanelMark } from "./panel-mark";
import type { PanelPerson } from "./types";

/** While the panel works: their marks, softly pulsing in turn (still when motion is reduced), and a line that changes. */
export function Conferring({ panel, title, lines }: { panel: PanelPerson[]; title: string; lines: string[] }) {
  const [at, setAt] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setAt((n) => (n + 1) % lines.length), 2600);
    return () => clearInterval(timer);
  }, [lines.length]);
  return (
    <div className="viva-conferring" role="status" aria-live="polite">
      <span className="viva-conferring__marks" aria-hidden>
        {panel.map((p, seat) => (
          <PanelMark key={p.id} id={p.id} seat={seat} size="lg" />
        ))}
      </span>
      <p className="viva-conferring__title">{title}</p>
      <p className="viva-conferring__line">{lines[at]}</p>
    </div>
  );
}
