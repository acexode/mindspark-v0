import { STANDING_WORDS, type ClassTopicNamed, type StudentTopics } from "@/lib/domain/school-lists/learning";
import type { SubjectView } from "@/lib/server/school-lists/learning";
import { HOW_COUNTED, Sharing, Spread, SpreadKey } from "./figures";

const SHORT = { knows: "Well", "getting-there": "OK", behind: "Hard", unknown: "" } as const;

/** The Topics part of a class that belongs to a school: this subject only, and only students who agreed. */
export function TopicsTab({ view }: { view: SubjectView }) {
  const begun = view.topics.filter((t) => t.counted > 0).sort((a, b) => b.behind - a.behind || (a.score ?? 101) - (b.score ?? 101));
  const rest = view.topics.filter((t) => t.counted === 0);
  if (view.sharing === 0 || begun.length === 0) {
    return (
      <section className="tch-empty">
        <h2>{view.sharing === 0 ? "Nobody shares their learning yet" : "Not enough answers yet"}</h2>
        <p>
          {view.sharing === 0
            ? "Students are asked when they first log in. Once they agree, you'll see here how well the class knows each topic in "
            : "When students have practised a few lessons, you'll see here how well the class knows each topic in "}
          {view.subject}.
        </p>
        {view.sharing > 0 && <Sharing sharing={view.sharing} onList={view.onList} />}
      </section>
    );
  }
  const columns = view.topics.map((t, i) => ({ ...t, i })).filter((t) => t.counted > 0);
  return (
    <div className="sl-view">
      <Sharing sharing={view.sharing} onList={view.onList} />
      <section className="tch-section" aria-labelledby="topics-title">
        <div className="tch-section__head">
          <h2 id="topics-title">How well the class knows {view.subject}</h2>
          <SpreadKey />
        </div>
        <ul className="sl-topics sl-topics--card">
          {begun.map((t) => (
            <TopicRow key={t.id} topic={t} />
          ))}
        </ul>
        {rest.length > 0 && (
          <p className="sl-quiet">
            Too few answers in: {rest.map((t) => t.name).join(", ")}.
          </p>
        )}
        <p className="sl-quiet">From everything students practise, not only your tests. {HOW_COUNTED}</p>
      </section>

      {view.patterns && (
        <section className="tch-section" aria-labelledby="patterns-title">
          <div className="tch-section__head">
            <h2 id="patterns-title">Mistakes many of them make</h2>
          </div>
          {view.patterns.length === 0 ? (
            <p className="sl-quiet">None shared by three or more students so far.</p>
          ) : (
            <ul className="sl-patterns">
              {view.patterns.map((p) => (
                <li key={p.name}>
                  <span>{p.name}</span>
                  <b>{p.students} students</b>
                </li>
              ))}
            </ul>
          )}
          <p className="sl-quiet">A count only. You see which mistake, never who makes it.</p>
        </section>
      )}

      <section className="tch-section" aria-labelledby="each-title">
        <div className="tch-section__head">
          <h2 id="each-title">Each student</h2>
        </div>
        <div className="tch-scroll sl-each" tabIndex={0} role="region" aria-labelledby="each-title">
          <table className="sl-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                {columns.map((t) => (
                  <th scope="col" key={t.id}>
                    {t.name}
                  </th>
                ))}
                <th scope="col" className="num">
                  Answers
                </th>
              </tr>
            </thead>
            <tbody>
              {view.students.map((s) => (
                <StudentRow key={s.id} student={s} columns={columns} />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function TopicRow({ topic }: { topic: ClassTopicNamed }) {
  return (
    <li>
      <span>
        {topic.name}
        {topic.behindNames.length > 0 && <small>{topic.behindNames.length > 6 ? `${topic.behindNames.slice(0, 5).join(", ")} and ${topic.behindNames.length - 5} more need help` : `${topic.behindNames.join(", ")} ${topic.behindNames.length === 1 ? "needs" : "need"} help`}</small>}
      </span>
      <Spread topic={topic} />
      <b>{topic.score === null ? <small>Too few for a figure</small> : `${topic.score}%`}</b>
    </li>
  );
}

function StudentRow({ student, columns }: { student: StudentTopics; columns: Array<{ id: string; i: number }> }) {
  return (
    <tr>
      <th scope="row">{student.name}</th>
      {columns.map(({ id, i }) => {
        const standing = student.topics[i]!;
        return (
          <td key={id}>
            {standing === "unknown" ? (
              <span className="sl-blank" aria-label={STANDING_WORDS.unknown}>
                –
              </span>
            ) : (
              <span className="sl-mark" data-part={standing} title={STANDING_WORDS[standing]}>
                {SHORT[standing]}
              </span>
            )}
          </td>
        );
      })}
      <td className="num">{student.answers}</td>
    </tr>
  );
}
