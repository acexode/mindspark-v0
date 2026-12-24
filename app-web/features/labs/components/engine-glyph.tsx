import type { LabEngineName } from "@/lib/content/lab-schema";

/** Line drawings of each engine's apparatus, in the card's ink. */
export function EngineGlyph({ engine }: { engine: LabEngineName }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (engine === "pendulum") {
    return (
      <svg viewBox="0 0 40 40" width="40" height="40">
        <path d="M6 5h28M20 5v4" {...common} />
        <path d="M20 9 L27 30" {...common} />
        <circle cx="28" cy="32" r="3.6" {...common} />
        <path d="M14 30.5a14 14 0 0 1 -1 -4" {...common} strokeDasharray="1.5 2.5" />
      </svg>
    );
  }
  if (engine === "dc-circuit") {
    return (
      <svg viewBox="0 0 40 40" width="40" height="40">
        <path d="M6 10h10M20 10h14v20H6V10" {...common} />
        <path d="M16 6v8M19 8v4" {...common} />
        <circle cx="20" cy="30" r="4.5" {...common} fill="var(--surface)" />
        <path d="M18.2 31.6l1.8-4 1.8 4M18.8 30.4h2.4" {...common} strokeWidth={1.4} />
      </svg>
    );
  }
  if (engine === "osmosis") {
    return (
      <svg viewBox="0 0 40 40" width="40" height="40">
        <path d="M11 5h18M13 5v26a4 4 0 0 0 4 4h6a4 4 0 0 0 4-4V5" {...common} />
        <path d="M13 13h14" {...common} strokeWidth={1.4} />
        <path d="M17.5 31q-1.5-5 .5-13h4.500q-2 7-.5 13z" {...common} strokeWidth={1.6} />
      </svg>
    );
  }
  if (engine === "optics") {
    return (
      <svg viewBox="0 0 40 40" width="40" height="40">
        <path d="M20 6q7 14 0 28q-7-14 0-28z" {...common} />
        <path d="M3 13h17L36 27M3 13l33 14" {...common} strokeWidth={1.4} />
        <path d="M3 9v11" {...common} />
      </svg>
    );
  }
  if (engine === "spring") {
    return (
      <svg viewBox="0 0 40 40" width="40" height="40">
        <path d="M6 4h22M17 4v3l5 2-10 3 10 3-10 3 10 3-5 2v4" {...common} />
        <path d="M11 27h12v8H11z" {...common} />
        <path d="M32 6v28M29 10h3M29 16h3M29 22h3M29 28h3" {...common} strokeWidth={1.4} />
      </svg>
    );
  }
  if (engine === "salt-analysis") {
    return (
      <svg viewBox="0 0 40 40" width="40" height="40">
        <path d="M13 9h14M15 9v20a5 5 0 0 0 10 0V9" {...common} />
        <path d="M15 20h10" {...common} strokeWidth={1.4} />
        <path d="M17.5 29q1.5-2.5 3 0t2.5-.5" {...common} strokeWidth={1.4} />
        <path d="M20 1.5v4" {...common} strokeDasharray="1.5 2" />
      </svg>
    );
  }
  if (engine === "metre-bridge") {
    return (
      <svg viewBox="0 0 40 40" width="40" height="40">
        <path d="M4 32V16h7M29 16h7v16M17 16h6" {...common} />
        <path d="M11 13h6v6h-6zM23 13h6v6h-6z" {...common} strokeWidth={1.4} />
        <path d="M4 32h32M8 32v2.5M14 32v2.5M20 32v2.5M26 32v2.5M32 32v2.5" {...common} strokeWidth={1.4} />
        <circle cx="20" cy="7" r="3.6" {...common} />
        <path d="M20 10.6V16M23.5 7.5Q33 12 26 31" {...common} strokeWidth={1.4} />
      </svg>
    );
  }
  if (engine === "moments") {
    return (
      <svg viewBox="0 0 40 40" width="40" height="40">
        <path d="M3 12h34v4H3z" {...common} />
        <path d="M20 16l5 7H15zM15 23v12M25 23v12M10 35h20" {...common} />
        <path d="M8 16v7M32 16v5" {...common} strokeWidth={1.4} />
        <circle cx="8" cy="26" r="3" {...common} />
        <path d="M29 21h6v6h-6z" {...common} />
      </svg>
    );
  }
  if (engine === "calorimetry") {
    return (
      <svg viewBox="0 0 40 40" width="40" height="40">
        <path d="M6 15h2v18h20V15h2" {...common} />
        <path d="M8 21h20" {...common} strokeWidth={1.4} />
        <path d="M11 25h6v5h-6zM14 25V8" {...common} strokeWidth={1.6} />
        <path d="M22 28V5a1.8 1.8 0 0 1 3.6 0v23a2.6 2.6 0 1 1-3.6 0z" {...common} fill="var(--surface)" />
      </svg>
    );
  }
  if (engine === "reaction-rate") {
    return (
      <svg viewBox="0 0 40 40" width="40" height="40">
        <path d="M16 4h8M17.5 4v9L9 29a2 2 0 0 0 1.8 3h18.4a2 2 0 0 0 1.8-3l-8.5-16V4" {...common} />
        <path d="M13.5 21h13" {...common} strokeWidth={1.4} />
        <path d="M15 35.5l10 2.5M25 35.5L15 38" {...common} strokeWidth={1.6} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 40" width="40" height="40">
      <path d="M18 3h4v20l-1 3h-2l-1-3z" {...common} />
      <path d="M18 8h2M18 12h2M18 16h2" {...common} strokeWidth={1.4} />
      <path d="M17 29h6v2l6 5H11l6-5z" {...common} />
    </svg>
  );
}
