import Link from "next/link";
import { Plus } from "@phosphor-icons/react/dist/ssr";
import { OpenInvites } from "@/features/schools/components/open-invites";
import { getCountry } from "@/lib/content/countries";
import { plural } from "@/lib/domain/classes/labels";
import { grantWords } from "@/lib/domain/schools/staff-rules";
import { requireSchool } from "@/lib/server/schools/access";
import { namedClasses, subjectNamesOf } from "@/lib/server/schools/view";

export const metadata = { title: "Staff — Mindspark" };

export default async function StaffPage({ params }: { params: Promise<{ schoolId: string }> }) {
  const { school, repo, staff: me } = await requireSchool((await params).schoolId, "admin");
  const at = `/school/${school.id}`;
  const [people, teaching, classes, open] = await Promise.all([repo.staff(), repo.teaching(), namedClasses(school, repo), repo.openInvites()]);
  const subjects = subjectNamesOf(school);
  const names = { classes: new Map(classes.map((c) => [c.id, c.name])), subjects };
  const when = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: getCountry(school.country).timeZone });
  const invites = open.flatMap((i) => {
    if (i.grant.kind !== "staff") return [];
    const over = Date.parse(i.expiresAt) <= Date.now();
    return [{ id: i.id, name: i.grant.name, as: grantWords(i.grant, names), until: `${over ? "Ran out on" : "Works until"} ${when.format(Date.parse(i.expiresAt))}`, over }];
  });
  const approved = school.status === "approved";
  /** "Mathematics: SS1 Gold, SS2 Gold", a subject at a time. */
  const work = (id: string) => {
    const by = new Map<string, string[]>();
    for (const c of classes) for (const t of teaching) if (t.classId === c.id && t.staffId === id) by.set(t.subjectKey, [...(by.get(t.subjectKey) ?? []), c.name]);
    return [...by].map(([key, at]) => ({ subject: subjects.get(key) ?? "", classes: at.length > 4 ? plural(at.length, "class", "classes") : at.join(", ") }));
  };
  return (
    <section className="page tch sch">
      <header className="tch-head">
        <div>
          <h1>Staff</h1>
          <p>{approved ? "Open someone to change what they teach or end their access." : "You can invite staff as soon as we've phoned the school. We'll call the number you gave us."}</p>
        </div>
        {approved && (
          <Link className="btn btn--primary" href={`${at}/staff/invite`}>
            <Plus size={18} weight="bold" aria-hidden /> Invite someone
          </Link>
        )}
      </header>

      {invites.length > 0 && (
        <section className="tch-section" aria-labelledby="invites-title">
          <h2 id="invites-title">Invited, not joined yet</h2>
          <OpenInvites schoolId={school.id} school={school.name} invites={invites} canSend={approved} />
        </section>
      )}

      <section className="tch-section" aria-labelledby="staff-title">
        <h2 id="staff-title" className={invites.length > 0 ? undefined : "visually-hidden"}>
          Working here
        </h2>
        <div className="sch-tablewrap">
          <table className="sch-table sch-table--links sch-table--stack">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Class teacher of</th>
                <th scope="col">Teaches</th>
              </tr>
            </thead>
            <tbody>
              {[...people]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((p) => {
                  const own = classes.filter((c) => c.classTeacherId === p.id).map((c) => c.name);
                  const does = work(p.id);
                  return (
                    <tr key={p.id}>
                      <th scope="row">
                        <Link href={`${at}/staff/${p.id}`}>{p.name}</Link>
                        <span>{[p.admin && "Administrator", p.id === me.id && "you"].filter(Boolean).join(", ")}</span>
                      </th>
                      <td data-label="Class teacher of" data-empty={own.length > 0 ? undefined : true}>{own.join(", ") || "–"}</td>
                      <td data-label="Teaches" data-empty={does.length > 0 ? undefined : true}>
                        {does.length === 0
                          ? "Nothing yet"
                          : does.map((d) => (
                              <span key={d.subject} className="sch-does">
                                <b>{d.subject}</b> {d.classes}
                              </span>
                            ))}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}
