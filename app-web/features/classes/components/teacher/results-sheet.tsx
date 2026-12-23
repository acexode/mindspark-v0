import Link from "next/link";
import { MathText } from "@/components/ui/math-text";
import type { Question } from "@/lib/content/schema";
import { BANDS, leadWords, type QuestionResult, type TestAnalysis, type TopicResult } from "@/lib/domain/classes/analysis";
import { classLevelName, plural } from "@/lib/domain/classes/labels";
import { clockWords, dayWords } from "@/lib/domain/classes/schedule";
import type { ClassRoom, ClassTest } from "@/lib/domain/classes/types";

interface Props {
  room: ClassRoom;
  test: ClassTest;
  subject: string;
  school?: string;
  questions: Question[];
  analysis: TestAnalysis;
  topicNames: Record<string, string>;
  /** Misconception id -> its name, as teachers read it. */
  ideas: Record<string, string>;
  questionsHref: string;
}

function Topics({ title, topics, names }: { title: string; topics: TopicResult[]; names: Record<string, string> }) {
  if (topics.length === 0) return null;
  return (
    <>
      <h3 className="tch-sheet__sub">{title}</h3>
      <ul className="tch-topics">
        {topics.map((t) => (
          <li key={t.subtopicId}>
            <b>{names[t.subtopicId]}</b>
            <span className="num">{t.percent}%</span>
            <i>{plural(t.questions, "question")}</i>
          </li>
        ))}
      </ul>
    </>
  );
}

function Missed({ q, question, idea }: { q: QuestionResult; question: Question | undefined; idea: string | null }) {
  const wrong = question?.options?.find((o) => o.id === q.topWrong?.optionId);
  const at = question?.options?.findIndex((o) => o.id === q.topWrong?.optionId) ?? -1;
  return (
    <li>
      <span className="tch-missed__n num">{q.number}</span>
      <div>
        <div className="tch-missed__stem">
          <MathText text={question?.stem ?? ""} />
        </div>
        <p>
          <b>
            {q.right} of {q.taken} got it.
          </b>{" "}
          {wrong && (
            <>
              {q.topWrong!.count} chose {"ABCD"[at]}, <MathText text={wrong.text} />.
            </>
          )}
          {idea && <span className="tch-missed__idea">Likely idea behind it: {idea}</span>}
        </p>
      </div>
    </li>
  );
}

/** A closed test on one sheet: what it says, who to help, what to teach again, then every mark. The same on A4. */
export function ResultsSheet({ room, test, subject, school, questions, analysis: a, topicNames, ideas, questionsHref }: Props) {
  const nameOf = (id: string) => topicNames[id] ?? "this topic";
  const tallest = Math.max(1, ...a.bands);
  const took = a.students.length;
  return (
    <article className="rpt-sheet tch-sheet">
      <header className="rpt-head">
        <span className="rpt-school-name">{school ?? "Mindspark"}</span>
        <p className="rpt-head__kind">Class test · {dayWords(test.closesAt)}</p>
      </header>
      <div className="rpt-who">
        <h1>{test.title}</h1>
        <p className="rpt-who__meta">
          {room.name}, {classLevelName(room.classLevel)} · {subject} · {plural(test.questionIds.length, "question")} in {test.minutes} minutes{test.extra?.minutes ? `, with ${test.extra.minutes} added for everyone` : ""}
        </p>
        <p className="rpt-lead">{leadWords(a, nameOf)}</p>
        {a.working.length > 0 && (
          <p className="tch-late">
            <b>Still working in extra time:</b> {a.working.map((s) => `${s.name} (until ${clockWords(s.until)})`).join(", ")}. {took > 0 && "They aren't in these figures yet."}
          </p>
        )}
      </div>

      {took > 0 && (
        <>
          <dl className="rpt-kpis">
            <div className="rpt-kpi">
              <dt>Class average</dt>
              <dd>
                {a.average}
                <span>%</span>
              </dd>
            </div>
            <div className="rpt-kpi">
              <dt>Middle mark</dt>
              <dd>
                {a.middle}
                <span>%</span>
              </dd>
            </div>
            <div className="rpt-kpi">
              <dt>Lowest to highest</dt>
              <dd>
                {a.lowest}–{a.highest}
                <span>%</span>
              </dd>
            </div>
            <div className="rpt-kpi">
              <dt>Took it</dt>
              <dd>
                {took}
                <span>of {took + a.absent.length + a.working.length}</span>
              </dd>
            </div>
          </dl>

          <div className="rpt-cols">
            <section className="rpt-block" aria-labelledby="rs-help">
              <h2 id="rs-help">Who needs help</h2>
              {a.help.length === 0 ? (
                <p className="rpt-empty">Nobody stands out. Everyone who took it is close to the rest of the class or above.</p>
              ) : (
                <ul className="tch-help">
                  {a.help.map((h) => (
                    <li key={h.memberId}>
                      <b>{h.name}</b>
                      <span>{h.reason}</span>
                    </li>
                  ))}
                </ul>
              )}
              {a.absent.length > 0 && (
                <>
                  <h3 className="tch-sheet__sub">Did not take it</h3>
                  <p className="tch-absent">{a.absent.map((s) => s.name).join(", ")}</p>
                </>
              )}
            </section>
            <div className="rpt-side">
              <section className="rpt-block" aria-labelledby="rs-spread">
                <h2 id="rs-spread">How the marks spread</h2>
                <ul className="tch-spread">
                  {BANDS.map((band, i) => (
                    <li key={band.label}>
                      <b className="num">{a.bands[i]}</b>
                      <span className="tch-spread__bar" style={{ height: `${(a.bands[i]! / tallest) * 100}%` }} data-low={i === 0 || undefined} />
                      <i>{band.label}</i>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="rpt-block" aria-labelledby="rs-topics">
                <h2 id="rs-topics">Topics</h2>
                <Topics title="Teach again" topics={a.reteach} names={topicNames} />
                <Topics title="A few minutes more" topics={a.shaky} names={topicNames} />
                <Topics title="Going well" topics={a.topics.filter((t) => !a.reteach.includes(t) && !a.shaky.includes(t)).reverse()} names={topicNames} />
              </section>
            </div>
          </div>

          {a.missed.length > 0 && (
            <section className="rpt-block" aria-labelledby="rs-missed">
              <h2 id="rs-missed">Questions most missed</h2>
              <ol className="tch-missed">
                {a.missed.map((q) => (
                  <Missed key={q.id} q={q} question={questions.find((x) => x.id === q.id)} idea={q.topWrong?.misconceptionId ? (ideas[q.topWrong.misconceptionId] ?? null) : null} />
                ))}
              </ol>
              <Link className="no-print tch-more" href={questionsHref}>
                See every question with its answer
              </Link>
            </section>
          )}

          <section className="rpt-block" aria-labelledby="rs-marks" data-long={a.students.length > 12 || undefined}>
            <h2 id="rs-marks">Every mark, by name</h2>
            <table className="tch-table tch-marks">
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col">Mark</th>
                  <th scope="col">Percent</th>
                  <th scope="col">Left blank</th>
                  <th scope="col">Minutes used</th>
                </tr>
              </thead>
              <tbody>
                {a.students.map((s) => (
                  <tr key={s.memberId}>
                    <th scope="row">
                      {s.name}
                      {s.extra > 0 && <small className="tch-extra">+{s.extra} min</small>}
                    </th>
                    <td>
                      {s.right}/{s.total}
                    </td>
                    <td>{s.percent}%</td>
                    <td>{s.blank || ""}</td>
                    <td>{s.minutes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
      <footer className="rpt-foot">
        <span>For the teacher&apos;s use. Please don&apos;t display it where students can compare marks.</span>
        <span>Mindspark</span>
      </footer>
    </article>
  );
}
