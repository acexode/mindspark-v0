/**
 * Tiny live previews of a renderer for the skills library, drawn in CSS with
 * the same tokens as the real thing, so they follow dark mode and contrast.
 * Purely decorative.
 */
export function SkillPreview({ renderer, variant }: { renderer: string; variant?: string }) {
  if (renderer === "notes" && variant === "handwritten") return <HandwrittenPreview />;
  if (renderer === "cards" && variant === "sticky") return <StickyPreview />;
  return null;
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
