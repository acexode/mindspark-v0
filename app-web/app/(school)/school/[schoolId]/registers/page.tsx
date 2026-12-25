import Link from "next/link";
import { CaretLeft, CaretRight } from "@phosphor-icons/react/dist/ssr";
import { plural } from "@/lib/domain/classes/labels";
import { requireSchool } from "@/lib/server/schools/access";
import { schoolRegisters } from "@/lib/server/school-days/all-classes";

export const metadata = { title: "Registers — Mindspark" };

interface Props {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<{ day?: string }>;
}

/** Every class's register for one day. */
export default async function RegistersPage({ params, searchParams }: Props) {
  const pass = await requireSchool((await params).schoolId, "admin-approved");
  const view = await schoolRegisters(pass, (await searchParams).day);
  const at = `/school/${pass.school.id}`;
  const taken = view.classes.filter((c) => c.taken);
  const away = taken.reduce((n, c) => n + c.taken!.absent, 0);
  return (
    <section className="page tch sch">
      <header className="tch-head">
        <div>
          <h1>Registers</h1>
          <p>
            {view.isToday ? "Today, " : ""}
            {view.dayName}
            {taken.length > 0 && `. ${taken.length} of ${plural(view.classes.length, "class", "classes")} taken, ${plural(away, "student")} absent.`}
          </p>
        </div>
        <nav className="reg-pages" aria-label="Another day">
          {view.before && (
            <Link className="btn btn--secondary btn--sm" href={`${at}/registers?day=${view.before}`}>
              <CaretLeft size={14} weight="bold" aria-hidden /> Day before
            </Link>
          )}
          {view.after && (
            <Link className="btn btn--secondary btn--sm" href={`${at}/registers?day=${view.after}`}>
              Day after <CaretRight size={14} weight="bold" aria-hidden />
            </Link>
          )}
        </nav>
      </header>
      {view.problem ? (
        <p className="reg-empty">
          {view.problem} {!pass.school.calendar && <Link href={`${at}/settings?tab=calendar`}>Set the dates</Link>}
        </p>
      ) : view.classes.length === 0 ? (
        <p className="reg-empty">
          There are no classes yet. <Link href={`${at}/classes/new`}>Add classes</Link>
        </p>
      ) : (
        <div className="sch-tablewrap">
          <table className="sch-table sch-table--links sch-table--stack reg-all">
            <thead>
              <tr>
                <th scope="col">Class</th>
                <th scope="col" className="sch-table__num">
                  Absent
                </th>
                <th scope="col" className="sch-table__num">
                  Late
                </th>
                <th scope="col" className="sch-table__num">
                  Here
                </th>
                <th scope="col">Taken</th>
              </tr>
            </thead>
            <tbody>
              {view.classes.map((c) => (
                <tr key={c.classId}>
                  <th scope="row">
                    <Link href={`${at}/registers/${c.classId}${view.isToday ? "" : `?day=${view.day}`}`}>{c.name}</Link>
                  </th>
                  <td className="sch-table__num" data-label="Absent">
                    {c.taken?.absent ?? <span data-empty>–</span>}
                  </td>
                  <td className="sch-table__num" data-label="Late">
                    {c.taken?.late ?? <span data-empty>–</span>}
                  </td>
                  <td className="sch-table__num" data-label="Here">
                    {c.taken?.here ?? <span data-empty>–</span>}
                  </td>
                  <td data-label="Taken">{c.taken ? `${c.taken.by}, ${c.taken.when}` : <span data-empty>{c.students === 0 ? "Nobody on the list" : c.classTeacher ? `Not yet. ${c.classTeacher} takes it` : "Not yet. No class teacher"}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="hd-quiet">Class teachers take the register on their phones, under My classes. You can open any class here to take it for them or to put a day right. A change to an earlier day is written in the school&apos;s record.</p>
    </section>
  );
}
