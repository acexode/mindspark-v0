import { Suspense } from "react";
import Link from "next/link";
import { CaretRight, Phone } from "@phosphor-icons/react/dist/ssr";
import { HeadClasses } from "@/features/school-days/components/head-classes";
import { HeadLearning } from "@/features/school-days/components/head-learning";
import { RecordList } from "@/features/schools/components/record";
import { SetupGuide } from "@/features/schools/components/setup-guide";
import { getCountry } from "@/lib/content/countries";
import { plural } from "@/lib/domain/classes/labels";
import { dateWords } from "@/lib/domain/schools/calendar";
import { isSetupStep, setupView } from "@/lib/domain/schools/setup";
import { requireSchool } from "@/lib/server/schools/access";
import { headToday } from "@/lib/server/school-days/head";
import { classLines, schoolHome } from "@/lib/server/schools/overview";
import { subjectRows } from "@/lib/server/schools/subject-rows";

export const metadata = { title: "School — Mindspark" };

interface Props {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<{ step?: string }>;
}

export default async function SchoolHomePage({ params, searchParams }: Props) {
  const pass = await requireSchool((await params).schoolId, "admin");
  const { school } = pass;
  const country = getCountry(school.country);
  const [home, head] = await Promise.all([schoolHome(pass), headToday(pass)]);
  const needs = [...head.needs, ...home.attention];
  const view = setupView(school, home.counts.students);
  const asked = (await searchParams).step;
  const open = view.steps.find((s) => s.id === asked && s.state !== "locked");
  // Until it is finished, or when a step left for later is opened again.
  const step = open?.id ?? (isSetupStep(view.next) ? view.next : null);
  const at = `/school/${school.id}`;
  const later = view.steps.filter((s) => s.state === "skipped");
  const { counts } = home;
  const facts: Array<[count: number, words: string, to: string]> = [
    [counts.classes, plural(counts.classes, "class", "classes"), "/classes"],
    [counts.staff, counts.staff === 1 ? "1 member of staff" : `${counts.staff} staff`, "/staff"],
    [counts.students, plural(counts.students, "student"), "/students"],
  ];

  return (
    <section className="page tch sch">
      <header className="tch-head">
        <div>
          <h1>{school.name}</h1>
          <p className="sch-facts">
            {facts.map(([count, words, to]) => count > 0 && <Link key={to} href={`${at}${to}`}>{words}</Link>)}
            {school.calendar && (
              <Link href={`${at}/settings?tab=calendar`}>
                {country.terms[school.calendar.term]}, ends {dateWords(school.calendar.endsOn)}
              </Link>
            )}
          </p>
        </div>
      </header>

      {school.status === "waiting" && (
        <aside className="sch-wait" aria-label="Waiting for our call">
          <Phone size={22} aria-hidden />
          <div>
            <b>We&apos;ll phone the school on {school.phone}</b>
            <p>
              We check that every school is real before anyone&apos;s child is on its lists. After the call you can invite staff and add students. Everything else you can do now.{" "}
              <Link href={`${at}/settings`}>Is the number wrong?</Link>
            </p>
          </div>
        </aside>
      )}

      {step ? (
        <SetupGuide school={school} view={view} step={step} classes={await classLines(pass)} table={await subjectRows(pass)} staff={counts.staff} />
      ) : (
        <>
          <section className="tch-section" aria-labelledby="attention-title">
            <h2 id="attention-title">Needs doing</h2>
            {needs.length === 0 ? (
              <p className="sch-none">{school.status === "waiting" ? "You've done everything you can for now. After our call, invite your staff, say who teaches what, and add students." : "Nothing just now. Every class has its teachers and every student can log in."}</p>
            ) : (
              <ul className="sch-todo">
                {needs.map((a) => (
                  <li key={a.id}>
                    <Link href={`${at}${a.to}`}>
                      <span>
                        <b>{a.title}</b>
                        <span>{a.why}</span>
                      </span>
                      <span className="sch-todo__go">
                        {a.action} <CaretRight size={14} weight="bold" aria-hidden />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {later.length > 0 && (
              <p className="sch-later">
                Left for later in the set-up:{" "}
                {later.map((s, i) => (
                  <span key={s.id}>
                    {i > 0 && ", "}
                    <Link href={`${at}?step=${s.id}`}>{s.id === "calendar" ? "dates" : s.id}</Link>
                  </span>
                ))}
                .
              </p>
            )}
          </section>
          <HeadClasses at={at} classes={head.classes} />
          {head.classes.some((c) => c.usage) && (
            <Suspense fallback={<p className="hd-wait">Working out how each year is doing…</p>}>
              <HeadLearning pass={pass} at={at} />
            </Suspense>
          )}
          <section className="tch-section" aria-labelledby="recent-title">
            <div className="tch-section__head">
              <h2 id="recent-title">Lately</h2>
              <Link href={`${at}/settings?tab=record`}>The whole record</Link>
            </div>
            <RecordList entries={home.recent} timeZone={country.timeZone} />
          </section>
        </>
      )}
    </section>
  );
}
