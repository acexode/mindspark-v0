import { notFound } from "next/navigation";
import { BackLink } from "@/features/family/components/back-link";
import { ReportSheet } from "@/features/report/components/report-sheet";
import { PrintButton } from "@/features/revision/components/print-button";
import { firstNameOf } from "@/lib/domain/family/words";
import { requireParentOf } from "@/lib/server/adults/access";
import { childReport } from "@/lib/server/family/view";

export const metadata = { title: "Progress report — Mindspark" };

export default async function ChildReportPage({ params }: { params: Promise<{ childId: string }> }) {
  const { child, link } = await requireParentOf((await params).childId);
  const report = await childReport(child, link);
  if (!report) notFound();
  return (
    <div className="page rpt-page">
      <div className="rpt-toolbar no-print">
        <BackLink href={`/family/${child.id}`}>{firstNameOf(child.profile.preferredName)}</BackLink>
        <PrintButton label="Print or save as PDF" />
      </div>
      <ReportSheet data={report.data} audience="parent" school={report.school} />
    </div>
  );
}
