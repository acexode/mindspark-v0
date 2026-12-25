import Link from "next/link";
import type { RegisterDue } from "@/lib/server/school-days/mine";

/** For a class teacher, first thing in the morning: the register, one tap from home. */
export function RegistersDue({ due }: { due: RegisterDue[] }) {
  if (due.length === 0) return null;
  return (
    <section aria-label="Today's register">
      <ul className="reg-due">
        {due.map((d) => (
          <li key={d.classId}>
            <div>
              <b>{d.className}&apos;s register</b>
              <br />
              <span>{d.taken ? "Taken today" : "Not taken yet today"}</span>
            </div>
            <Link className={d.taken ? "btn btn--secondary" : "btn btn--primary"} href={`/teach/school/${d.classId}?tab=register`}>
              {d.taken ? "See it" : "Take the register"}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
