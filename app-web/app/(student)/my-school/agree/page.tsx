import { redirect } from "next/navigation";
import { StartAtTop } from "@/features/school-lists/components/start-at-top";
import { WhatStaffSee } from "@/features/school-lists/components/what-staff-see";
import { YesForm } from "@/features/school-lists/components/yes-form";
import { classStudentAccess } from "@/lib/server/classes/access";
import { toAgree } from "@/lib/server/school-lists/join";

export const metadata = { title: "Your school — Mindspark" };

/** Asked at the first log-in of an account a school made. Nothing is shared by not answering. */
export default async function AgreeSchoolPage() {
  const access = await classStudentAccess();
  if (!access.ok) redirect("/home");
  const [place] = await toAgree(access.profileId);
  if (!place) redirect("/profile/who-can-see");
  return (
    <section className="page cls">
      <StartAtTop />
      <div className="cls-join">
        <header className="cls-join__who">
          <p className="ms-plain">Your school</p>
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
          <h2>What your teachers can see</h2>
          <p>So they can help you, staff would see this. You can use Mindspark either way, and stop sharing whenever you like. Tests your teachers set need a yes.</p>
          <WhatStaffSee />
          <YesForm kind="agree" school={place.school} schoolId={place.schoolId} name={access.profile.preferredName === place.listedAs ? "" : access.profile.preferredName} />
        </div>
      </div>
    </section>
  );
}
