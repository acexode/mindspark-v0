import Link from "next/link";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { BroadsheetPages } from "@/features/school-cards/components/broadsheet";
import { NotPublished } from "@/features/school-cards/components/not-published";
import { PrintNow } from "@/features/school-cards/components/print-now";
import { BackLink } from "@/features/school-lists/components/back-link";
import { plural } from "@/lib/domain/family/words";
import { broadsheetOf } from "@/lib/domain/school-cards/broadsheet";
import { requireSchool } from "@/lib/server/schools/access";
import { toPrint } from "@/lib/server/school-cards/print";

export const metadata = { title: "Broadsheet — Mindspark" };

export default async function BroadsheetPage({ params }: { params: Promise<{ schoolId: string; sheetId: string }> }) {
  const { schoolId, sheetId } = await params;
  const pass = await requireSchool(schoolId, "admin");
  const found = await toPrint(pass, sheetId);
  if (!found) notFound();
  const { sheet, className, termName, face, cards } = found;
  const at = `/school/${pass.school.id}/results/${sheet.id}`;
  const table = broadsheetOf(cards);
  return (
    <section className="page tch rc-print">
      <BackLink href={at}>{className} results</BackLink>
      <header className="tch-head no-print">
        <div>
          <h1>Broadsheet</h1>
          <p>
            Every student in {className} and their total in each subject, {termName} {sheet.year}. {cards.length > 0 && `It prints on ${plural(table.pages.length, "A4 page")}, on its side.`}
          </p>
        </div>
        {cards.length > 0 && <PrintNow>Print the broadsheet</PrintNow>}
      </header>
      {cards.length === 0 ? (
        <NotPublished at={at} className={className} published={sheet.status === "published"} />
      ) : (
        <>
          <div className="rc-bar no-print">
            <Link href={`${at}/print` as Route}>Each student&apos;s report sheet</Link>
          </div>
          <BroadsheetPages sheet={table} school={cards[0]!.card.school.name} className={className} term={`${termName}, ${sheet.year}`} logo={face.logo} />
        </>
      )}
    </section>
  );
}
