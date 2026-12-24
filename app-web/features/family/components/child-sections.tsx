import { MathText } from "@/components/ui/math-text";
import { patternsWords, type PatternsReport } from "@/lib/domain/report/patterns";
import type { SubjectWords } from "@/lib/domain/family/subjects";
import { longDay, nameSome } from "@/lib/domain/family/words";
import type { ChildView, ClassTestLine } from "@/lib/server/family/view";

export function Subjects({ going, notStarted, name, university }: { going: SubjectWords[]; notStarted: string[]; name: string; university: boolean }) {
  const noun = university ? "Courses" : "Subjects";
  return (
    <section className="fam-section">
      <h2>{noun}</h2>
      {going.length === 0 ? (
        <p>{name} hasn&apos;t practised anything yet. Each one shows here once they answer their first questions.</p>
      ) : (
        <ul className="fam-list">
          {going.map((s) => (
            <li key={s.id}>
              <div className="fam-list__top">
                <h3>{s.name}</h3>
                <b data-tone={s.tone}>{s.word}</b>
              </div>
              <p>
                {s.covered}.{s.strongest && ` Strongest in ${s.strongest}.`}
                {s.needsPractice && ` ${s.needsPractice} needs more practice.`}
              </p>
            </li>
          ))}
        </ul>
      )}
      {going.length > 0 && notStarted.length > 0 && <p className="fam-section__rest">Not started yet: {nameSome(notStarted, notStarted.length)}.</p>}
    </section>
  );
}

export function Tests({ tests }: { tests: ClassTestLine[] }) {
  if (tests.length === 0) return null;
  return (
    <section className="fam-section">
      <h2>Class tests</h2>
      <ul className="fam-list">
        {tests.map((t) => (
          <li key={`${t.title}${t.closedAt}`} className="fam-list__row">
            <div>
              <h3>{t.title}</h3>
              <p>
                {t.subject}, {longDay(t.closedAt)}
              </p>
            </div>
            <b>
              {t.right} of {t.total}
            </b>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Patterns({ patterns, name }: { patterns: PatternsReport; name: string }) {
  const { title, line } = patternsWords(patterns, "parent", name);
  return (
    <section className="fam-section">
      <h2>{title}</h2>
      <p>{line}</p>
      {patterns.working.length > 0 && (
        <ul className="fam-list">
          {patterns.working.map((pattern) => (
            <li key={pattern}>
              <MathText text={pattern} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function Results({ results, name, university }: { results: NonNullable<ChildView["results"]>; name: string; university: boolean }) {
  return (
    <section className="fam-section">
      <h2>{university ? "Results and GPA" : "School results"}</h2>
      <p>{results.line}</p>
      {results.semesters.length > 0 && (
        <ul className="fam-list">
          {results.semesters.map((s) => (
            <li key={s.label} className="fam-list__row">
              <h3>{s.label}</h3>
              <b>{s.gpa}</b>
            </li>
          ))}
        </ul>
      )}
      <p className="fam-section__rest">{name} typed these in. Mindspark hasn&apos;t checked them with the school.</p>
    </section>
  );
}
