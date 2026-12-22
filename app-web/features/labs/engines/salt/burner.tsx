"use client";

import { chem } from "./test-tube";

/** A Bunsen burner on the bench, drawn with its mouth at (0, 0). */
export function Burner({ lit, tint, low, wide }: { lit: boolean; /** Spread under a tube held in it. */ wide?: boolean; /** A `--chem-*` colour the salt gives the flame. */ tint?: string | null; low?: boolean }) {
  return (
    <g>
      {lit && (
        <g className="salt-flame"><g transform={low ? "scale(1.2 .72)" : wide ? "scale(1.9 1)" : undefined}>
          <path d="M-15 0 C-24 -34 -8 -58 0 -104 C8 -58 24 -34 15 0 Z" fill={chem("flame-outer")} opacity=".5" />
          <path d="M-9 0 C-13 -22 -4 -36 0 -58 C4 -36 13 -22 9 0 Z" fill={chem("flame-inner")} opacity=".9" />
          {tint && (
            <>
              <path d="M-12 -34 C-28 -66 -10 -92 0 -146 C10 -92 28 -66 12 -34 C6 -26 -6 -26 -12 -34 Z" fill={chem(tint)} opacity=".62" />
              <path d="M-7 -40 C-14 -64 -5 -84 0 -116 C5 -84 14 -64 7 -40 C4 -35 -4 -35 -7 -40 Z" fill={chem(tint)} />
            </>
          )}
        </g></g>
      )}
      <rect x="-9" y="0" width="18" height="70" rx="2" className="salt-steel" />
      <rect x="-12" y="46" width="24" height="16" rx="3" className="salt-steel salt-steel--collar" />
      <circle cx="0" cy="54" r="3.6" className="salt-port" />
      <path d="M-30 84 Q-28 70 -10 70 H10 Q28 70 30 84 Z" className="salt-steel" />
      <rect x="-34" y="82" width="68" height="8" rx="3" className="salt-steel salt-steel--base" />
      <path d="M12 76 H40 Q54 76 60 90" className="salt-hose" />
    </g>
  );
}
