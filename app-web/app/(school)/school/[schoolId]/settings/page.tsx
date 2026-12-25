import Link from "next/link";
import { CalendarForm } from "@/features/schools/components/calendar-form";
import { DetailsForm } from "@/features/schools/components/details-form";
import { LetterheadForm } from "@/features/schools/components/letterhead-form";
import { LogoPicker } from "@/features/schools/components/logo-picker";
import { RecordList } from "@/features/schools/components/record";
import { SubjectsTable } from "@/features/schools/components/subjects-table";
import { SchemesForm } from "@/features/school-results/components/scheme/schemes-form";
import { countryChoice } from "@/features/schools/country-choice";
import { getCountry } from "@/lib/content/countries";
import { schoolYears, todayIn } from "@/lib/domain/schools/calendar";
import { requireSchool, type SchoolPass } from "@/lib/server/schools/access";
import { schemesView } from "@/lib/server/school-results/sheets";
import { subjectRows } from "@/lib/server/schools/subject-rows";

export const metadata = { title: "School details — Mindspark" };

const TABS = [
  { id: "details", label: "Details" },
  { id: "calendar", label: "Calendar" },
  { id: "subjects", label: "Subjects" },
  { id: "results", label: "Results" },
  { id: "record", label: "Record" },
] as const;
type Tab = (typeof TABS)[number]["id"];

interface Props {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<{ tab?: string }>;
}

export default async function SettingsPage({ params, searchParams }: Props) {
  const pass = await requireSchool((await params).schoolId, "admin");
  const asked = (await searchParams).tab;
  const tab: Tab = TABS.find((t) => t.id === asked)?.id ?? "details";
  const at = `/school/${pass.school.id}/settings`;
  return (
    <section className="page tch sch">
      <header className="tch-head">
        <div>
          <h1>School</h1>
        </div>
      </header>
      <nav className="tch-tabs" aria-label="School">
        {TABS.map((t) => (
          <Link key={t.id} href={t.id === "details" ? at : `${at}?tab=${t.id}`} aria-current={t.id === tab ? "page" : undefined} scroll={false}>
            {t.label}
          </Link>
        ))}
      </nav>
      <Body tab={tab} pass={pass} />
    </section>
  );
}

async function Body({ tab, pass }: { tab: Tab; pass: SchoolPass }) {
  const { school, repo } = pass;
  const country = getCountry(school.country);
  if (tab === "calendar") {
    return (
      <section className="tch-section" aria-labelledby="calendar-title">
        <div>
          <h2 id="calendar-title">The term now</h2>
          <p className="sch-hint">Change these when a new term begins. Results from earlier terms stay where they are.</p>
        </div>
        <div className="sch-panel">
          <CalendarForm schoolId={school.id} calendar={school.calendar} yearLabel={country.yearLabel} terms={country.terms} years={schoolYears(todayIn(country.timeZone))} />
        </div>
      </section>
    );
  }
  if (tab === "subjects") {
    return (
      <section className="tch-section" aria-labelledby="subjects-title">
        <div>
          <h2 id="subjects-title">Subjects and who takes them</h2>
          <p className="sch-hint">A tick covers every class at that level. A dash means some of them take it. Change one class on its own page.</p>
        </div>
        <SubjectsTable schoolId={school.id} {...await subjectRows(pass)} />
      </section>
    );
  }
  if (tab === "results") {
    return (
      <section className="tch-section" aria-labelledby="results-title">
        <div>
          <h2 id="results-title">How the school marks</h2>
          <p className="sch-hint">What each subject&apos;s mark is made of, the grades, and what goes on the report card. Each group of classes can be marked its own way.</p>
        </div>
        <SchemesForm schoolId={school.id} {...await schemesView(pass)} />
      </section>
    );
  }
  if (tab === "record") {
    return (
      <section className="tch-section" aria-labelledby="record-title">
        <div>
          <h2 id="record-title">Who did what</h2>
          <p className="sch-hint">Everything that changed who can see what, and who changed it. Nobody can edit or remove a line. The newest 200 are shown.</p>
        </div>
        <RecordList entries={await repo.log()} timeZone={country.timeZone} />
      </section>
    );
  }
  return (
    <div className="sch-two">
      <section className="tch-section" aria-labelledby="details-title">
        <h2 id="details-title">Name and place</h2>
        <div className="sch-panel">
          <DetailsForm schoolId={school.id} country={countryChoice(country)} values={{ school: school.name, country: school.country, region: school.region, town: school.town, phone: school.phone }} />
        </div>
        <h2 id="letterhead-title">On report sheets</h2>
        <p className="sch-hint">Printed under the school&apos;s name on the next results you publish. Leave out anything you don&apos;t want there.</p>
        <div className="sch-panel" role="group" aria-labelledby="letterhead-title">
          <LetterheadForm schoolId={school.id} phone={school.phone} letterhead={school.letterhead} />
        </div>
      </section>
      <aside className="sch-side">
        <section aria-labelledby="logo-title">
          <h2 id="logo-title">Logo</h2>
          <LogoPicker schoolId={school.id} logo={school.logo} />
        </section>
      </aside>
    </div>
  );
}
