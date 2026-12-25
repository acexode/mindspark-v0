import Link from "next/link";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { CardSheet } from "@/features/school-cards/components/card-sheet";
import { NotPublished } from "@/features/school-cards/components/not-published";
import { PickStudent } from "@/features/school-cards/components/pick-student";
import { PrintNow } from "@/features/school-cards/components/print-now";
import { BackLink } from "@/features/school-lists/components/back-link";
import { requireSchool } from "@/lib/server/schools/access";
import { toPrint } from "@/lib/server/school-cards/print";

export const metadata = { title: "Print report sheets — Mindspark" };

export default async function PrintSheetsPage({ params, searchParams }: { params: Promise<{ schoolId: string; sheetId: string }>; searchParams: Promise<{ student?: string }> }) {
  const { schoolId, sheetId } = await params;
  const pass = await requireSchool(schoolId, "admin");
  const found = await toPrint(pass, sheetId);
  if (!found) notFound();
  const { sheet, className, termName, face, cards } = found;
  const { student } = await searchParams;
  const shown = student ? cards.filter((c) => c.studentId === student) : cards;
  if (student && shown.length === 0 && cards.length > 0) notFound();
  const at = `/school/${pass.school.id}/results/${sheet.id}`;
  return (
    <section className="page tch rc-print">
      <BackLink href={at}>{className} results</BackLink>
      <header className="tch-head no-print">
        <div>
          <h1>Report sheets</h1>
          <p>
            {className}, {termName} {sheet.year}.{cards.length > 0 && " Each student has one A4 page, and it prints exactly as you see it here."}
          </p>
        </div>
        {shown.length > 0 && <PrintNow>{shown.length === 1 ? "Print this sheet" : `Print ${shown.length} sheets`}</PrintNow>}
      </header>
      {cards.length === 0 ? (
        <NotPublished at={at} className={className} published={sheet.status === "published"} />
      ) : (
        <>
          <div className="rc-bar no-print">
            <PickStudent at={`${at}/print`} students={cards.map((c) => ({ id: c.studentId, name: c.card.student.name }))} now={student ?? ""} />
            <Link href={`${at}/broadsheet` as Route}>The whole class on one table</Link>
          </div>
          <div className="rc-paper">
            {shown.map((c) => (
              <CardSheet key={c.studentId} card={c.card} face={face} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
