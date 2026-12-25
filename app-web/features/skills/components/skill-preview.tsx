"use client";

import { useCurriculum } from "@/components/layout/curriculum-context";

/**
 * Tiny live previews of a renderer for the skills library, drawn in CSS with
 * the same tokens as the real thing, so they follow dark mode and contrast.
 * Purely decorative.
 */
export function SkillPreview({ renderer, variant }: { renderer: string; variant?: string }) {
  if (renderer === "notes" && variant === "handwritten") return <HandwrittenPreview />;
  if (renderer === "cards" && variant === "sticky") return <StickyPreview />;
  if (renderer === "dialogue") return <DialoguePreview variant={variant} />;
  return null;
}

const IGCSE_ANALOGY = { who: "tutor" as const, text: "Think of a current like traffic on one road…" };

const DIALOGUE_PREVIEWS: Record<string, Array<{ who: "tutor" | "you"; text: string }>> = {
  socrates: [
    { who: "tutor", text: "What happens to both sides if you add 3?" },
    { who: "you", text: "They stay equal?" },
    { who: "tutor", text: "Yes. So what could you add to get x alone?" },
  ],
  analogy: [
    { who: "tutor", text: "Think of a current like okada traffic on one road…" },
    { who: "tutor", text: "Where it stops working: charge isn't used up." },
  ],
  hint: [
    { who: "you", text: "I'm stuck on 2x + 5 = 17" },
    { who: "tutor", text: "Small nudge: what is stopping 2x being alone?" },
  ],
  "check-work": [
    { who: "you", text: "2x = 17 + 5, so x = 11" },
    { who: "tutor", text: "Line 1 is where it slips: check the sign of 5." },
  ],
};

function DialoguePreview({ variant }: { variant?: string }) {
  const igcse = useCurriculum() === "igcse";
  const usual = DIALOGUE_PREVIEWS[variant ?? ""] ?? DIALOGUE_PREVIEWS.socrates;
  const lines = igcse && variant === "analogy" ? [IGCSE_ANALOGY, ...usual.slice(1)] : usual;
  return (
    <div className="skp skp--dialogue" aria-hidden>
      {lines.map((line, index) => (
        <span key={index} className="skp-bubble" data-who={line.who}>
          {line.text}
        </span>
      ))}
    </div>
  );
}

function HandwrittenPreview() {
  return (
    <div className="skp skp--paper" aria-hidden>
      <span className="skp-title">Quadratic equations</span>
      <span className="skp-line" style={{ ["--w" as string]: "78%", ["--y" as string]: "76px" }}>
        <i className="skp-hl" />
      </span>
      <span className="skp-line" style={{ ["--w" as string]: "62%", ["--y" as string]: "98px" }} />
      <span className="skp-box">x = −b ± √(b² − 4ac) / 2a</span>
      <span className="skp-line" style={{ ["--w" as string]: "70%", ["--y" as string]: "164px" }} />
      <span className="skp-margin">don&apos;t lose the − root!</span>
    </div>
  );
}

function StickyPreview() {
  const notes = [
    { colour: 1, tilt: -4, text: "Zero product rule" },
    { colour: 3, tilt: 3, text: "b² − 4ac" },
    { colour: 2, tilt: -2, text: "Watch the ±" },
    { colour: 4, tilt: 5, text: "Sum = −b/a" },
  ];
  return (
    <div className="skp skp--board" aria-hidden>
      {notes.map((note) => (
        <span key={note.text} className="skp-note" data-colour={note.colour} style={{ ["--tilt" as string]: `${note.tilt}deg` }}>
          {note.text}
        </span>
      ))}
    </div>
  );
}
