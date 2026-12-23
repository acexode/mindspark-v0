import Link from "next/link";
import { redirect } from "next/navigation";
import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import { ClassesGate } from "@/features/classes/components/student/classes-gate";
import { CodeForm } from "@/features/classes/components/student/code-form";
import { JoinForm } from "@/features/classes/components/student/join-form";
import { WhatTheySee } from "@/features/classes/components/student/what-they-see";
import { readClassCode, showClassCode } from "@/lib/domain/classes/code";
import { classLevelName } from "@/lib/domain/classes/labels";
import { classStudentAccess } from "@/lib/server/classes/access";
import { previewClass } from "@/lib/server/classes/membership";

export const metadata = { title: "Join a class — Mindspark" };

/** Whose class it is and what they will see, before anything is shared. */
export default async function JoinClassPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const code = readClassCode((await searchParams).code ?? "");
  const access = await classStudentAccess();
  if (!access.ok) return <ClassesGate code={code ? showClassCode(code) : undefined} />;
  if (!code) redirect("/classes");
  const found = await previewClass(access.profileId, code);
  const back = (
    <Link href="/classes" className="tch-back">
      <CaretLeft size={14} weight="bold" aria-hidden /> Classes
    </Link>
  );
  if (!found.ok) {
    return (
      <section className="page cls">
        {back}
        <header className="cls-head">
          <h1>We couldn&apos;t find that class</h1>
        </header>
        <CodeForm error={found.message} code={code} />
      </section>
    );
  }
  const { face } = found;
  if (found.already) redirect(`/classes/${face.id}`);
  return (
    <section className="page cls">
      {back}
      <div className="cls-join">
        <header className="cls-join__who">
          <p>{showClassCode(code)}</p>
          <h1>{face.name}</h1>
          <dl>
            <div>
              <dt>Teacher</dt>
              <dd>{face.teacher}</dd>
            </div>
            <div>
              <dt>School</dt>
              <dd>{face.school ?? "Not given"}</dd>
            </div>
            <div>
              <dt>Class</dt>
              <dd>
                {classLevelName(face.classLevel)}, {face.subjects.join(", ")}
              </dd>
            </div>
          </dl>
        </header>
        <div className="cls-join__what">
          <h2>Before you join</h2>
          <WhatTheySee teacher={face.teacher} />
          <JoinForm code={code} name={access.profile.preferredName} teacher={face.teacher} />
        </div>
      </div>
    </section>
  );
}
