import type { Attendance } from "@/lib/server/school-days/mine";
import { MARK_WORDS } from "@/lib/domain/school-days/register";

const SHOWN = 6;

/** A student's own days at school this term, for them or their parent. Their words, their dates, and no judgement. */
export function AttendanceSection({ attendance, className }: { attendance: Attendance[]; className: string }) {
  return attendance.map((a) => (
    <section key={a.school} className={className} aria-label={`Days in school, ${a.school}`}>
      <h2>Days in school</h2>
      <p>{a.line}</p>
      {a.days.length > 0 && <Days days={a.days.slice(0, SHOWN)} />}
      {a.days.length > SHOWN && (
        <details className="att-more">
          <summary>{a.days.length - SHOWN} more</summary>
          <Days days={a.days.slice(SHOWN)} />
        </details>
      )}
      <p className="att-from">From the register at {a.school}, {a.term.toLowerCase()}. If a day looks wrong, ask the class teacher.</p>
    </section>
  ));
}

function Days({ days }: { days: Attendance["days"] }) {
  return (
    <ul className="att-days">
      {days.map((d) => (
        <li key={d.day}>
          <span>{d.dayName}</span>
          <b data-mark={d.mark}>{MARK_WORDS[d.mark]}</b>
        </li>
      ))}
    </ul>
  );
}
