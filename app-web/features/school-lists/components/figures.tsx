import { MIN_ANSWERS, MIN_STUDENTS, type ClassTopic } from "@/lib/domain/school-lists/learning";
import type { SubjectFigures } from "@/lib/server/school-lists/learning";

/** How a class stands on one topic: one bar cut in three, and the same said in words beside it. */
export function Spread({ topic }: { topic: ClassTopic }) {
  const parts = [
    { key: "behind", n: topic.behind, words: "finding it hard" },
    { key: "getting-there", n: topic.gettingThere, words: "getting there" },
    { key: "knows", n: topic.knows, words: "know it well" },
  ].filter((p) => p.n > 0);
  return (
    <span className="sl-spread" role="img" aria-label={parts.map((p) => `${p.n} ${p.words}`).join(", ")}>
      {parts.map((p) => (
        <span key={p.key} data-part={p.key} style={{ flexGrow: p.n }}>
          {p.n}
        </span>
      ))}
    </span>
  );
}

export function SpreadKey() {
  return (
    <p className="sl-key">
      <span data-part="behind">Finding it hard</span>
      <span data-part="getting-there">Getting there</span>
      <span data-part="knows">Know it well</span>
    </p>
  );
}

/** How the numbers are made, once on each page that has them. */
export const HOW_COUNTED = `A student counts for a topic after ${MIN_ANSWERS} answers in one of its lessons, and a class gets a figure from ${MIN_STUDENTS} students up.`;

/** Every subject the class is taught, as class figures only. */
export function SubjectList({ subjects }: { subjects: SubjectFigures[] }) {
  return (
    <ul className="sl-subjects">
      {subjects.map((s) => {
        const known = s.topics.filter((t) => t.score !== null).sort((a, b) => a.score! - b.score!);
        return (
          <li key={s.key}>
            <div className="sl-subjects__head">
              <h3>{s.subject}</h3>
              <p>{s.teacher ?? "Nobody teaches this yet"}</p>
            </div>
            <dl>
              <div>
                <dt>Topics, on average</dt>
                <dd>{s.score === null ? <span className="sl-blank">{s.topics.length === 0 ? "No lessons yet" : "Too few answers"}</span> : `${s.score}%`}</dd>
              </div>
              <div>
                <dt>Class tests</dt>
                <dd>{s.tests.given === 0 ? <span className="sl-blank">None yet</span> : s.tests.average === null ? <span className="sl-blank">Too few sat them</span> : `${s.tests.average}%`}</dd>
              </div>
            </dl>
            {known.length > 0 && (
              <details>
                <summary>
                  {known.length} of {s.topics.length} topics have enough answers
                </summary>
                <ul className="sl-topics">
                  {known.map((t) => (
                    <li key={t.id}>
                      <span>{t.name}</span>
                      <Spread topic={t} />
                      <b>{t.score}%</b>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Who the figures are about, said before any of them. */
export function Sharing({ sharing, onList }: { sharing: number; onList: number }) {
  if (sharing === onList) return null;
  return (
    <p className="sl-sharing">
      {sharing === 0 ? "Nobody in this class has agreed to share their learning yet" : `${sharing} of ${onList} students have agreed to share their learning`}. The rest are asked when they log in, and aren&apos;t counted here.
    </p>
  );
}
