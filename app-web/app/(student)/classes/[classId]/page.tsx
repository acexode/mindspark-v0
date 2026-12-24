import Link from "next/link";
import { notFound } from "next/navigation";
import { CaretLeft, CheckCircle } from "@phosphor-icons/react/dist/ssr";
import { ClassesGate } from "@/features/classes/components/student/classes-gate";
import { LeaveButton } from "@/features/classes/components/student/leave-button";
import { TestRows } from "@/features/classes/components/student/test-rows";
import { WhatTheySee } from "@/features/classes/components/student/what-they-see";
import { classLevelName } from "@/lib/domain/classes/labels";
import { classStudentAccess } from "@/lib/server/classes/access";
import { countClosedTests } from "@/lib/server/classes/settle";
import { myClasses } from "@/lib/server/classes/sitting";

export const metadata = { title: "Class — Mindspark" };

interface Props {
  params: Promise<{ classId: string }>;
  searchParams: Promise<{ joined?: string }>;
}

export default async function StudentClassPage({ params, searchParams }: Props) {
  const access = await classStudentAccess();
  if (!access.ok) return <ClassesGate />;
  const { classId } = await params;
  const now = Date.now();
  await countClosedTests(access.profileId, now);
  const mine = (await myClasses(access.profileId, now)).find((c) => c.face.id === classId);
  if (!mine) notFound();
  const { face, tests, joinedAs } = mine;

  return (
    <section className="page cls">
      <Link href="/classes" className="tch-back">
        <CaretLeft size={14} weight="bold" aria-hidden /> Classes
      </Link>
      {(await searchParams).joined === "1" && (
        <p className="banner banner--success" role="status">
          <CheckCircle size={20} weight="fill" aria-hidden /> You&apos;re in. {face.teacher} sees you as {joinedAs}.
        </p>
      )}
      <header className="cls-head">
        <h1>{face.name}</h1>
        <p>
          {face.teacher}
          {face.school && `, ${face.school}`} · {classLevelName(face.classLevel)} · {face.subjects.join(", ")}
        </p>
      </header>
      <section aria-labelledby="class-tests" className="cls-class">
        <h2 id="class-tests">Tests</h2>
        {tests.length === 0 ? <p className="cls-quiet">No tests yet. When {face.teacher} sets one, it appears here and on your home page.</p> : <TestRows tests={tests} now={now} />}
      </section>
      <section aria-labelledby="class-sees" className="cls-class">
        <h2 id="class-sees">What you share here</h2>
        {face.bySchool ? (
          <p className="cls-quiet">
            {face.school ?? "Your school"} put you in this class as {joinedAs}. {face.teacher} sees your results in tests here, and how well you know each topic in {face.subjects.join(" and ")}. <Link href="/profile/who-can-see">Everyone who can see my work</Link>
          </p>
        ) : (
          <>
            <p className="cls-quiet">You joined as {joinedAs}.</p>
            <WhatTheySee teacher={face.teacher} />
            <div>
              <LeaveButton classId={face.id} className={face.name} teacher={face.teacher} />
            </div>
          </>
        )}
      </section>
    </section>
  );
}
