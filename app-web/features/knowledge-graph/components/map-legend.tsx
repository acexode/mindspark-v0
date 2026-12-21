const STATES = [
  ["not-started", "Not started"],
  ["exploring", "Exploring"],
  ["developing", "Developing"],
  ["proficient", "Proficient"],
  ["mastered", "Mastered"],
] as const;

/** What the colours and lines mean. Decorative for screen readers: each node says its own state. */
export function MapLegend({ courseOrder }: { courseOrder: boolean }) {
  return (
    <ul className="kg-legend" aria-hidden>
      {STATES.map(([cls, label]) => (
        <li key={cls} className={`is-${cls}`}>
          {label}
        </li>
      ))}
      <li className="is-line">{courseOrder ? "Course order" : "Builds on"}</li>
      {!courseOrder && <li className="is-later-line">Later in school</li>}
    </ul>
  );
}
