import Link from "next/link";
import type { Route } from "next";
import { BackLink } from "@/features/family/components/back-link";
import { nothingShared } from "@/features/family/components/child-card";
import { Exams } from "@/features/family/components/exams";
import { StudyDays } from "@/features/family/components/study-days";
import { Patterns, Results, Subjects, Tests } from "@/features/family/components/child-sections";
import { WeekBlock } from "@/features/family/components/week-block";
import { AttendanceSection } from "@/features/school-days/components/attendance";
import { PARENT_NEVER_SEES, SHARE_CHOICES } from "@/lib/domain/family/sees";
import { SchoolReports } from "@/features/school-cards/components/school-reports";
import { requireParentOf } from "@/lib/server/adults/access";
import { attendanceOf } from "@/lib/server/school-days/mine";
import { childView, type ChildView } from "@/lib/server/family/view";
import { cardsForParent } from "@/lib/server/school-cards/mine";

export const metadata = { title: "Your child — Mindspark" };

export default async function ChildPage({ params }: { params: Promise<{ childId: string }> }) {
  const { child, link, adult } = await requireParentOf((await params).childId);
  const view = await childView(child, link, adult.country);
  const { name, sight } = view;
  const cards = (await cardsForParent(child, link)) ?? [];
  const attendance = sight.school ? await attendanceOf(child.id, name) : [];
  return (
    <section className="page fam fam-page">
      <BackLink href="/family">Family</BackLink>
      <header className="fam-head">
        <h1>{name}</h1>
        <p>{view.place}</p>
      </header>

      <section className="fam-week">{view.sharesNothing ? <p className="fam-week__line">{nothingShared(name)}</p> : <WeekBlock week={view.week} name={name} />}</section>
      {view.consent === "due" && (
        <p className="banner banner--info fam-due">
          <span>
            We need your agreement to the privacy notice for {name}. <Link href={`/family/${view.id}/account#agreement` as Route}>Read and agree</Link>
          </span>
        </p>
      )}
      {sight.report && (
        <Link href={`/family/${view.id}/report` as Route} className="btn btn--primary fam-report">
          Open the progress report
        </Link>
      )}

      <SchoolReports cards={cards} childId={view.id} />
      <AttendanceSection attendance={attendance} className="fam-section" />
      {view.days && <StudyDays days={view.days} name={name} />}
      {view.subjects && <Subjects name={name} university={view.university} {...view.subjects} />}
      <Exams utme={view.utme} ssce={view.ssce} name={name} />
      <Tests tests={view.tests} />
      {view.patterns && <Patterns patterns={view.patterns} name={name} />}
      {view.results && <Results results={view.results} name={name} university={view.university} />}
      {view.university && <NotShared view={view} />}

      <footer className="fam-end">
        <p>{PARENT_NEVER_SEES}</p>
        <Link href={`/family/${view.id}/account` as Route}>{sight.care ? `${name}'s account and privacy` : `Unlink from ${name}`}</Link>
      </footer>
    </section>
  );
}

/** Said plainly, so an empty space is never read as something hidden or gone wrong. */
function NotShared({ view: { sight, name, sharesNothing } }: { view: ChildView }) {
  const missing = SHARE_CHOICES.filter(({ key }) => !sight[key]).map((c) => c.label.replace(/^[A-Z](?=[a-z])/, (l) => l.toLowerCase()));
  if (sharesNothing || missing.length === 0) return null;
  return <p className="fam-note">{`${name} hasn't chosen to share their ${missing.join(", or ")}. That's their choice to make.`}</p>;
}
