import { CORRECTIONS_SHOWN } from "@/lib/domain/school-cards/layout";
import { dayAt, dayOn, gradeKey } from "@/lib/domain/school-cards/words";
import { RATING_MAX, type ReportCard } from "@/lib/domain/school-results/types";

/** Under the marks: attendance, ratings, what was written, room to sign, and how to read the grades. */
export function SheetFoot({ card, timeZone }: { card: ReportCard; timeZone: string }) {
  const { attendance, corrections } = card;
  const shown = corrections.slice(-CORRECTIONS_SHOWN);
  const absent = card.subjects.some((s) => Object.values(s.marks).includes("absent"));
  const days: Array<[string, number]> = attendance
    ? [["Days open", attendance.opened], ["Present", attendance.present], ["Late", attendance.late], ["Absent", attendance.absent]]
    : [];
  return (
    <>
      {(attendance || card.ratings.length > 0) && (
        <div className="rc-conduct">
          {attendance && (
            <section>
              <h3>Attendance</h3>
              <dl className="rc-days">
                {days.map(([label, n]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{n}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          {card.ratings.length > 0 && (
            <section>
              <h3>
                Conduct <span>{RATING_MAX} is best</span>
              </h3>
              <dl className="rc-ratings">
                {card.ratings.map((r) => (
                  <div key={r.name}>
                    <dt>{r.name}</dt>
                    <dd>
                      <span className="rc-pips" aria-hidden>
                        {Array.from({ length: RATING_MAX }, (_, i) => (
                          <i key={i} data-on={i < r.value || undefined} />
                        ))}
                      </span>
                      {r.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>
      )}

      <div className="rc-comments">
        <Comment title="Class teacher's comment" said={card.teacherComment} />
        <Comment title="Head's comment" said={card.headComment} />
      </div>
      {card.nextTermStarts && (
        <p className="rc-next">
          Next term starts on <b>{dayOn(card.nextTermStarts)}</b>
        </p>
      )}

      <div className="rc-key">
        <p>
          <b>Grades</b>
          {gradeKey(card.bands).map((g) => (
            <span key={g.grade}>
              <b>{g.grade}</b> {g.from}–{g.to} {g.remark}
            </span>
          ))}
          {absent && (
            <span>
              <b>Abs</b> absent, counted as 0
            </span>
          )}
        </p>
        {shown.length > 0 && (
          <p>
            <b>Corrected after publishing</b>
            {corrections.length > shown.length && <span>{corrections.length - shown.length} earlier, in the school&apos;s record</span>}
            {shown.map((c, i) => (
              <span key={i}>
                {dayAt(c.at, timeZone)}: {c.said}
              </span>
            ))}
          </p>
        )}
      </div>
    </>
  );
}

/** With nothing written there is a ruled line, for a pen. */
function Comment({ title, said }: { title: string; said: ReportCard["teacherComment"] }) {
  return (
    <section className="rc-comment">
      <h3>{title}</h3>
      {said?.text ? <p>{said.text}</p> : <p className="rc-blank" />}
      <div className="rc-sign">
        <span>Signature</span>
        <span>Date</span>
        {said?.by && <b>{said.by}</b>}
      </div>
    </section>
  );
}
