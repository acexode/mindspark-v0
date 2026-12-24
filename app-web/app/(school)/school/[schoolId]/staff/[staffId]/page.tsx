import Link from "next/link";
import { notFound } from "next/navigation";
import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import { AdminSwitch, EndAccess, GiveClasses } from "@/features/schools/components/person-controls";
import { getCountry } from "@/lib/content/countries";
import { isOnlyAdmin } from "@/lib/domain/schools/staff-rules";
import { requireSchool } from "@/lib/server/schools/access";
import { freeWork } from "@/lib/server/schools/overview";
import { namedClasses, subjectNamesOf } from "@/lib/server/schools/view";

export const metadata = { title: "Staff — Mindspark" };

export default async function PersonPage({ params }: { params: Promise<{ schoolId: string; staffId: string }> }) {
  const { schoolId, staffId } = await params;
  const pass = await requireSchool(schoolId, "admin");
  const { school, repo, staff: me } = pass;
  const them = await repo.staffById(staffId);
  if (!them || them.leftAt) notFound();
  const [classes, teaching, staff, work] = await Promise.all([namedClasses(school, repo), repo.teaching({ staffId }), repo.staff(), freeWork(pass)]);
  const subjects = subjectNamesOf(school);
  const at = `/school/${school.id}`;
  const own = classes.filter((c) => c.classTeacherId === staffId);
  const theirs = classes.flatMap((c) => {
    const taught = teaching.filter((t) => t.classId === c.id).map((t) => subjects.get(t.subjectKey) ?? "");
    return taught.length > 0 ? [{ ...c, taught }] : [];
  });
  const self = me.id === staffId;
  const only = isOnlyAdmin(staff, staffId);
  const person = { id: them.id, name: them.name };
  const joined = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: getCountry(school.country).timeZone }).format(Date.parse(them.joinedAt));

  return (
    <section className="page tch tch--narrow sch">
      <Link href={`${at}/staff`} className="tch-back">
        <CaretLeft size={14} weight="bold" aria-hidden /> Staff
      </Link>
      <header className="tch-head">
        <div>
          <h1>{them.name}</h1>
          <p>
            {them.admin ? "Administrator" : "Teacher"}
            {self && " (you)"}, here since {joined}
          </p>
        </div>
      </header>

      <section className="tch-section" aria-labelledby="work-title">
        <h2 id="work-title">What {self ? "you teach" : "they teach"}</h2>
        {theirs.length + own.length === 0 ? (
          <p className="sch-none">Nothing yet.{work.length === 0 && classes.length > 0 ? " Every subject has a teacher. To give them one, open the class." : ""}</p>
        ) : (
          <ul className="sch-list">
            {classes
              .filter((c) => own.some((o) => o.id === c.id) || theirs.some((t) => t.id === c.id))
              .map((c) => (
                <li key={c.id}>
                  <div>
                    <b>{c.name}</b>
                    <span>{[own.some((o) => o.id === c.id) && "Class teacher", ...(theirs.find((t) => t.id === c.id)?.taught ?? [])].filter(Boolean).join(", ")}</span>
                  </div>
                  <Link className="btn btn--ghost btn--sm" href={`${at}/classes/${c.id}`} aria-label={`Change ${c.name}`}>
                    Change
                  </Link>
                </li>
              ))}
          </ul>
        )}
        {work.length > 0 && <GiveClasses schoolId={school.id} person={person} work={work} />}
      </section>

      <section className="tch-section" aria-labelledby="rights-title">
        <h2 id="rights-title">Access</h2>
        <div className="tch-settings">
          <div className="tch-setting">
            <div>
              <h3>{them.admin ? "Administrator" : "Not an administrator"}</h3>
              <p>
                {only
                  ? `${self ? "You're" : "They're"} the only one. A school must always have an administrator, so make someone else one before you change this.`
                  : them.admin
                    ? "Sees every class, student and member of staff, and can change all of this."
                    : "Sees only the classes in the list above."}
              </p>
            </div>
            {!only && <AdminSwitch schoolId={school.id} person={person} self={self} admin={them.admin} />}
          </div>
          {!only && (
            <div className="tch-setting">
              <div>
                <h3>{self ? "Leave the school" : "No longer works here?"}</h3>
                <p>{self ? "You stop seeing the school at once." : "End their access on their last day. It takes effect at once."} Tests and results stay with the school.</p>
              </div>
              <EndAccess schoolId={school.id} person={person} self={self} others={staff.filter((s) => s.id !== staffId).map(({ id, name }) => ({ id, name }))} jobs={theirs.length + own.length} />
            </div>
          )}
        </div>
      </section>
    </section>
  );
}
