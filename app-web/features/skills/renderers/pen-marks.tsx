/**
 * Hand-drawn pen marks for the handwritten notes. Each is a stretched SVG
 * whose stroke keeps its width (non-scaling-stroke) and takes its colour from
 * `currentColor`, so ink colours stay role tokens. All are decorative.
 */

const STROKE = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", vectorEffect: "non-scaling-stroke" } as const;

/** A slightly uneven line under a heading. */
export function PenUnderline({ double = false }: { double?: boolean }) {
  return (
    <svg className="pen-underline" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden focusable="false">
      <path d="M2 6.5 C 40 4.2, 90 7.6, 138 5.4 S 186 4.8, 198 5.6" strokeWidth="2.2" {...STROKE} />
      {double && <path d="M8 10.6 C 52 9, 104 11.4, 150 9.8 S 188 9.6, 194 10.2" strokeWidth="1.6" {...STROKE} />}
    </svg>
  );
}

/** A box drawn round a formula: four strokes that overshoot at the corners, as a pen does. */
export function PenBox() {
  return (
    <svg className="pen-box" viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden focusable="false">
      <path d="M-3 6 C 70 1.5, 170 9.5, 303 3" strokeWidth="1.7" {...STROKE} />
      <path d="M297.5 -4 C 301 30, 294 66, 298.5 104" strokeWidth="1.7" {...STROKE} />
      <path d="M302 94.5 C 220 99, 110 92, -2 97.5" strokeWidth="1.7" {...STROKE} />
      <path d="M2.5 103 C 0 68, 5.5 34, 1.5 -3" strokeWidth="1.7" {...STROKE} />
    </svg>
  );
}

/** A loop drawn round something important: a rounded oblong, so it stays clear of the words even over two lines. It does not quite close, like a real one. */
export function PenLoop() {
  return (
    <svg className="pen-loop" viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden focusable="false">
      <path
        d="M70 5 C 150 0, 240 2, 278 6 C 298 9, 301 30, 299 52 C 298 80, 293 96, 262 97 C 180 101, 80 99, 30 96 C 5 94, 0 74, 1 50 C 2 22, 8 8, 42 5 C 80 2, 120 4, 160 7"
        strokeWidth="1.8"
        {...STROKE}
      />
    </svg>
  );
}

/** A curved arrow from a margin note back towards the line it explains. */
export function PenArrow() {
  return (
    <svg className="pen-arrow" viewBox="0 0 48 28" aria-hidden focusable="false">
      <path d="M44 22 C 34 25, 18 22, 8 9" strokeWidth="1.8" {...STROKE} />
      <path d="M5.5 16.5 L 7.6 8.2 L 15.4 10.6" strokeWidth="1.8" {...STROKE} />
    </svg>
  );
}
