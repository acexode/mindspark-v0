import { notFound } from "next/navigation";
import { SchoolCodeForm } from "@/features/school-lists/components/school-code-form";
import { SchoolGate } from "@/features/school-lists/components/school-gate";
import { StartAtTop } from "@/features/school-lists/components/start-at-top";
import { WhatStaffSee } from "@/features/school-lists/components/what-staff-see";
import { YesForm } from "@/features/school-lists/components/yes-form";
import { readInviteCode, showInviteCode } from "@/lib/domain/schools/codes";
import { classStudentAccess } from "@/lib/server/classes/access";
import { lookAtPlace } from "@/lib/server/school-lists/join";
import { schoolsAvailable } from "@/lib/server/schools/available";

export const metadata = { title: "Join your school — Mindspark" };

/** A student who already uses Mindspark, with the code from their slip: whose school, what staff would see, then a choice. */
export default async function JoinSchoolPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  if (!schoolsAvailable()) notFound();
  const raw = (await searchParams).code ?? "";
  const code = readInviteCode(raw);
  const access = await classStudentAccess();
  if (!access.ok) return <SchoolGate code={code ?? undefined} />;
  const found = code ? await lookAtPlace(access.profileId, access.profile, code) : null;
  if (!found?.ok) {
    const error = found ? found.message : raw ? "A school code is ten letters and numbers, like KHM4R 7WXYF. Check it and try again." : undefined;
    return (
      <section className="page cls">
        <header className="cls-head">
          <h1>Join your school</h1>
          <p>If your school gave you a slip, it has a code for students who already use Mindspark. You keep this account and everything in it.</p>
        </header>
        <SchoolCodeForm error={error} code={raw || undefined} />
      </section>
    );
  }
  const { place } = found;
  return (
    <section className="page cls">
      <StartAtTop />
      <div className="cls-join">
        <header className="cls-join__who">
          <p>{showInviteCode(found.code)}</p>
          <h1>{place.school}</h1>
          <dl>
            <div>
              <dt>Class</dt>
              <dd>{place.className}</dd>
            </div>
            <div>
              <dt>Listed as</dt>
              <dd>{place.listedAs}</dd>
            </div>
          </dl>
        </header>
        <div className="cls-join__what">
          <h2>Before you join</h2>
          <p>Your account stays yours, with everything you&apos;ve done in it. The school can never change your password. Staff would see this and nothing more:</p>
          <WhatStaffSee />
          {place.leaving && <p className="banner banner--warning">You&apos;re at {place.leaving} now. Joining {place.school} takes you off their list, and their staff stop seeing your learning.</p>}
          <p className="cls-quiet">Not {place.listedAs}? Then this isn&apos;t your slip. Don&apos;t join, and give it back.</p>
          <YesForm kind="join" school={place.school} code={found.code} />
        </div>
      </div>
    </section>
  );
}
