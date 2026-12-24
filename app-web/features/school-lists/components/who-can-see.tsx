import Link from "next/link";
import { JOB_WORDS, NEVER, SEES } from "@/lib/domain/school-lists/sees";
import type { SchoolSeeing, StaffPerson, WhoCanSee } from "@/lib/server/school-lists/who";
import { TakeBack } from "./take-back";

const list = new Intl.ListFormat("en-GB", { type: "conjunction" });

/** Every person, and exactly what they see. Then what nobody sees, and what has been done to the account. */
export function WhoCanSeeView({ who, parentsHref }: { who: WhoCanSee; parentsHref: string | null }) {
  const nobody = who.schools.length === 0 && who.parents.length === 0 && who.teachers.length === 0;
  return (
    <>
      {nobody && (
        <section className="ms-block">
          <h2>Only you</h2>
          <p>Nobody else can see your work. If you join a school or a teacher&apos;s class, or link a parent, they&apos;ll be listed here.</p>
        </section>
      )}
      {who.schools.map((s) => (
        <School key={s.id} school={s} />
      ))}
      {who.teachers.length > 0 && (
        <section className="ms-block" aria-labelledby="who-teachers">
          <h2 id="who-teachers">Classes you joined with a code</h2>
          <ul className="ms-people">
            {who.teachers.map((t) => (
              <li key={t.id}>
                <div>
                  <b>{t.teacher}</b>
                  <span>{t.className}</span>
                </div>
                <p>
                  Your results in the tests they set, and nothing else. <Link href={`/classes/${t.id}`}>About this class</Link>
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {parentsHref && (
        <section className="ms-block" aria-labelledby="who-parents">
          <div className="ms-block__head">
            <h2 id="who-parents">Parents and guardians</h2>
            <Link className="btn btn--ghost btn--sm" href={parentsHref}>
              {who.parents.length > 0 ? "See or change this" : "Link a parent"}
            </Link>
          </div>
          <p>{who.parents.length > 0 ? `${list.format(who.parents)} ${who.parents.length === 1 ? "is" : "are"} linked to you.` : "Nobody is linked to you."}</p>
        </section>
      )}
      <section className="ms-block" aria-labelledby="who-never">
        <h2 id="who-never">What nobody sees but you</h2>
        <ul className="ms-never">
          {NEVER.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </section>
      {who.happened.length > 0 && (
        <section className="ms-block" aria-labelledby="who-done">
          <h2 id="who-done">What was done to your account</h2>
          <ol className="ms-done">
            {who.happened.map((h) => (
              <li key={h.id}>
                <p>
                  {h.said}
                  {h.isNew && <em>New</em>}
                </p>
                <span>
                  {h.by}, {h.when}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

function School({ school }: { school: SchoolSeeing }) {
  const title = `school-${school.id}`;
  return (
    <section className="ms-block" aria-labelledby={title}>
      <div className="ms-block__head">
        <div>
          <h2 id={title}>{school.name}</h2>
          <p>{school.className}</p>
        </div>
        {school.agreedOn && <TakeBack schoolId={school.id} school={school.name} />}
      </div>
      {!school.agreedOn && (
        <div className="ms-ask">
          <p>You haven&apos;t agreed yet, so staff see only your name on the class list and whether you&apos;ve logged in.</p>
          <Link className="btn btn--primary" href="/my-school/agree">
            Read and decide
          </Link>
        </div>
      )}
      <ul className="ms-people">
        {school.staff.map((p, i) => (
          <Person key={i} person={p} agreed={school.agreedOn !== null} />
        ))}
      </ul>
      <p className="ms-small">
        {school.agreedOn && `You agreed on ${school.agreedOn}. `}
        {school.madeBySchool ? "The school made your account, so an administrator or your class teacher can give you a new password. You're always told." : "This account is your own, so the school can't change its password."}
      </p>
    </section>
  );
}

function Person({ person, agreed }: { person: StaffPerson; agreed: boolean }) {
  const jobs = person.jobs.map((j) => (j === "teacher" ? `Teaches you ${list.format(person.subjects)}` : JOB_WORDS[j]));
  const sees = agreed ? person.jobs.flatMap((j) => SEES[j].map((s) => s.words)) : [];
  return (
    <li>
      <div>
        <b>{person.name}</b>
        <span>{jobs.join(". ")}</span>
      </div>
      {sees.length > 0 && (
        <ul>
          {[...new Set(sees)].map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </li>
  );
}
