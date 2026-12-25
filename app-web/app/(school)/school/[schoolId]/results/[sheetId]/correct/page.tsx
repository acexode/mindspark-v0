import { notFound, redirect } from "next/navigation";
import { BackLink } from "@/features/school-lists/components/back-link";
import { CorrectForm } from "@/features/school-results/components/sheet/correct-form";
import { getCountry } from "@/lib/content/countries";
import { dayIn } from "@/lib/domain/school-results/words";
import { requireSheet } from "@/lib/server/school-results/access";
import { requireSchool } from "@/lib/server/schools/access";

export const metadata = { title: "Correct a mark — Mindspark" };

/** One student's published card, to put a mark right. */
export default async function CorrectPage({ params, searchParams }: { params: Promise<{ schoolId: string; sheetId: string }>; searchParams: Promise<{ student?: string }> }) {
  const { schoolId, sheetId } = await params;
  await requireSchool(schoolId, "admin");
  const pass = await requireSheet(sheetId, "decide", { schoolId });
  const at = `/school/${schoolId}/results/${sheetId}`;
  if (pass.sheet.status !== "published") redirect(at);
  const studentId = (await searchParams).student;
  const card = (await pass.repo.cards(sheetId)).find((r) => r.studentId === studentId)?.card;
  if (!studentId || !card) notFound();
  const day = dayIn(getCountry(pass.school.country).timeZone);
  const subjects = [...card.subjects.map((s) => ({ key: s.key, name: s.name, marks: s.marks })), ...pass.school.subjects.filter((s) => !card.subjects.some((c) => c.key === s.key)).map((s) => ({ key: s.key, name: s.name, marks: null }))];
  return (
    <section className="page tch tch--narrow sch">
      <BackLink href={`${at}?tab=class`}>{pass.className}</BackLink>
      <header className="tch-head">
        <div>
          <h1>Correct {card.student.name}&apos;s marks</h1>
          <p>
            {card.className}, {card.termName}, {card.year}. You see everything that changes before it does.
          </p>
        </div>
      </header>
      <CorrectForm sheetId={sheetId} studentId={studentId} name={card.student.name} parts={card.parts} subjects={subjects} />
      {card.corrections.length > 0 && (
        <section className="tch-section" aria-labelledby="before-title">
          <h2 id="before-title">Corrected already</h2>
          <ul className="sch-list">
            {card.corrections.map((c, i) => (
              <li key={i}>
                <div>{c.said}</div>
                <span>{day(c.at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
