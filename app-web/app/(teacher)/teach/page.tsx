import Link from "next/link";
import { Plus } from "@phosphor-icons/react/dist/ssr";
import { FirstClass } from "@/features/classes/components/teacher/first-class";
import { WaitingForClasses } from "@/features/classes/components/teacher/waiting-for-classes";
import { NoticeBoard } from "@/features/notices/components/notice-board";
import { RegistersDue } from "@/features/school-days/components/registers-due";
import { Notices } from "@/features/classes/components/teacher/notices";
import { ResultsLine } from "@/features/school-results/components/results-line";
import { showClassCode } from "@/lib/domain/classes/code";
import { classLevelName, plural } from "@/lib/domain/classes/labels";
import { greeting, localHour } from "@/lib/domain/student/activity";
import { teacherHome } from "@/lib/server/classes/home";
import { requireTeaching } from "@/lib/server/classes/require-teacher";
import { noticesOf } from "@/lib/server/notices/read";
import { registersDue } from "@/lib/server/school-days/mine";
import { whoToAsk } from "@/lib/server/schools/staff";

export const metadata = { title: "Your classes — Mindspark" };

export default async function TeacherHomePage() {
  const { teacher, ownClasses } = await requireTeaching();
  const now = Date.now();
  const [{ classes, notices }, due, fromSchool] = await Promise.all([teacherHome(teacher.id, now), registersDue(teacher.id), noticesOf(teacher.id, "staff", now)]);

  return (
    <section className="page tch">
      <header className="tch-head">
        <div>
          <h1>
            {greeting(localHour())}, {teacher.name}
          </h1>
          {teacher.school && <p>{teacher.school}</p>}
        </div>
        {ownClasses && classes.length > 0 && (
          <Link className="btn btn--primary" href="/teach/classes/new">
            <Plus size={18} weight="bold" aria-hidden /> New class
          </Link>
        )}
      </header>

      <RegistersDue due={due} />
      <ResultsLine adultId={teacher.id} />
      <NoticeBoard notices={fromSchool} />

      {classes.length === 0 && !ownClasses ? (
        <WaitingForClasses schools={await whoToAsk(teacher.id)} />
      ) : classes.length === 0 ? (
        <FirstClass />
      ) : (
        <>
          <Notices notices={notices} now={now} />
          <section className="tch-section" aria-labelledby="classes-title">
            <h2 id="classes-title">Your classes</h2>
            <ul className="tch-classes">
              {classes.map(({ room, subjects, students, last }) => (
                <li key={room.id}>
                  <Link href={`/teach/classes/${room.id}`}>
                    <span className="tch-classes__level">{classLevelName(room.classLevel)}</span>
                    <span className="tch-classes__name">
                      <b>{room.name}</b>
                      <span>{subjects.join(", ")}</span>
                    </span>
                    <span className="tch-classes__fact">
                      <span>{students === 0 && !room.schoolId ? "Join code" : "Students"}</span>
                      <b className="num">{students === 0 && !room.schoolId ? showClassCode(room.code) : students}</b>
                    </span>
                    <span className="tch-classes__fact">
                      <span>{last ? last.title : "Last test"}</span>
                      <b className="num">{last ? `${last.average}%` : "None yet"}</b>
                    </span>
                    <span className="visually-hidden">{plural(students, "student")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </section>
  );
}
