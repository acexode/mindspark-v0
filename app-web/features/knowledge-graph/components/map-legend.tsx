const STATES = [
  ["not-started", "Not started"],
  ["exploring", "Exploring"],
  ["developing", "Developing"],
  ["proficient", "Proficient"],
  ["mastered", "Mastered"],
] as const;

/**
 * What the colours and lines mean. Decorative for screen readers: each node says its own state. "Placed past" and
 * "Later in school" are listed only for a student who has some of it here (so never at university).
 */
export function MapLegend({ courseOrder, placed, later }: { courseOrder: boolean; placed: boolean; later: boolean }) {
  return (
    <ul className="kg-legend" aria-hidden>
      {placed && <li className="is-placed">Placed past</li>}
      {STATES.map(([cls, label]) => (
        <li key={cls} className={`is-${cls}`}>
          {label}
        </li>
      ))}
      <li className="is-line">{courseOrder ? "Course order" : "Builds on"}</li>
      {later && <li className="is-later-line">Later in school</li>}
    </ul>
  );
}
