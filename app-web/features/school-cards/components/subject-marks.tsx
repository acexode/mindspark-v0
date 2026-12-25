import { average, figure, markWords, ordinal, yearWords } from "@/lib/domain/school-cards/words";
import type { CardSubject, ReportCard } from "@/lib/domain/school-results/types";

/** Every subject as a line to read: the total and grade first, what made it up under it. */
export function SubjectMarks({ card }: { card: ReportCard }) {
  if (card.subjects.length === 0) return null;
  return (
    <section className="rc-section" aria-labelledby="rc-marks">
      <h2 id="rc-marks">Every subject</h2>
      <ul className="rc-subjects">
        {card.subjects.map((s) => (
          <li key={s.key}>
            <div className="rc-subjects__top">
              <h3>{s.name}</h3>
              <p>
                <b>{figure(s.total)}</b> <span>{[s.grade, s.remark].filter(Boolean).join(", ")}</span>
              </p>
            </div>
            <p className="rc-subjects__parts">{card.parts.map((p) => `${p.name} ${s.marks[p.key] === "absent" ? "absent" : `${markWords(s.marks[p.key])} of ${p.max}`}`).join(", ")}.</p>
            {beside(s, card).map((line) => (
              <p key={line} className="rc-subjects__more">
                {line}
              </p>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}

function beside(s: CardSubject, card: ReportCard): string[] {
  // In a class of one there is nobody to compare with.
  const inClass = card.classSize < 2 ? [] : [
    s.position !== undefined && `${ordinal(s.position)} in the class`,
    s.classAverage !== undefined && `class average ${average(s.classAverage)}`,
    s.highest !== undefined && s.lowest !== undefined && `marks from ${figure(s.lowest)} to ${figure(s.highest)}`,
  ].filter((words): words is string => Boolean(words));
  const earlier = (s.terms ?? []).slice(0, card.term).map((t) => (t === null ? "none" : figure(t)));
  return [
    ...(inClass.length > 0 ? [`${inClass.join(", ").replace(/^./, (c) => c.toUpperCase())}.`] : []),
    ...(s.yearAverage !== undefined ? [`${yearWords(card)} ${average(s.yearAverage)}${earlier.length > 0 ? ` (terms before: ${earlier.join(", ")})` : ""}.`] : []),
  ];
}
