import Link from "next/link";
import type { Route } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { SchoolCard } from "@/features/report/components/school-card";
import { ReportSheet } from "@/features/report/components/report-sheet";
import { PrintButton } from "@/features/revision/components/print-button";
import { vivaLine } from "@/lib/domain/report/viva";
import type { Audience } from "@/lib/domain/report/types";
import { currentSessionId, readProfile } from "@/lib/server/profile/store";
import { listVivaSessions } from "@/lib/server/viva/store";
import { cardsOf, publishedTerms } from "@/lib/server/school-cards/mine";
import { buildReport } from "@/lib/server/report/view";
import { readCalibration } from "@/lib/server/confidence/calibration";
import { localDate } from "@/lib/domain/student/activity";

export const metadata = { title: "Progress report — Mindspark" };

type SearchParams = Promise<{ for?: string }>;

export default async function ReportPage({ searchParams }: { searchParams: SearchParams }) {
  const profile = await readProfile();
  if (!profile) {
    return (
      <section className="page">
        <EmptyState title="No report yet" description="Set up your profile and answer a few questions, then your report appears here." actionLabel="Get started" actionHref="/onboarding" />
      </section>
    );
  }

  const { for: forParam } = await searchParams;
  const audience: Audience = forParam === "parent" ? "parent" : "student";
  const profileId = await currentSessionId();
  const [calibration, vivas, cards] = await Promise.all([readCalibration(), profileId ? listVivaSessions(profileId) : [], profileId ? cardsOf(profileId, profile) : []]);
  const data = { ...buildReport(profile, localDate(), calibration, publishedTerms(cards)), vivas: vivaLine(vivas, profile.educationLevel === "undergraduate") };

  return (
    <div className="page rpt-page">
      <div className="rpt-toolbar no-print">
        <div className="rpt-toggle" role="group" aria-label="Who is this report for?">
          <Link href={"/report" as Route} aria-current={audience === "student" ? "page" : undefined}>
            For the student
          </Link>
          <Link href={"/report?for=parent" as Route} aria-current={audience === "parent" ? "page" : undefined}>
            For a parent
          </Link>
        </div>
        <PrintButton label="Print or save as PDF" />
      </div>
      <ReportSheet data={data} audience={audience} school={profile.school ?? null} />
      <SchoolCard school={profile.school ?? null} />
    </div>
  );
}
