import { redirect } from "next/navigation";
import { Composer } from "@/features/study-lab/components/composer";
import { MaterialList } from "@/features/study-lab/components/material-list";
import { studentAudience, studyLabAccess, textMayLeaveThisLaptop } from "@/lib/server/materials/access";
import { topicSuggestions } from "@/lib/server/materials/reference";
import { listMaterials } from "@/lib/server/materials/store";
import { readProfile } from "@/lib/server/profile/store";

export const metadata = { title: "Study lab — Mindspark" };

export default async function StudyLabPage() {
  const access = await studyLabAccess();
  // Secondary students have no study lab; anyone without a profile is sent to set one up.
  if (!access.ok) redirect(access.status === 401 ? "/signup" : "/home");

  const materials = await listMaterials(access.profileId);
  const [online, audience, profile] = await Promise.all([textMayLeaveThisLaptop(), studentAudience(), readProfile()]);

  const questions = materials.reduce((n, m) => n + m.questions.length, 0);
  const attempts = materials.flatMap((m) => Object.values(m.attempts));
  const accuracy = attempts.length > 0 ? Math.round((attempts.filter(Boolean).length / attempts.length) * 100) : null;

  return (
    <section className="page study-lab">
      <header className="lab-hero">
        <div className="lab-hero__text">
          <span className="eyebrow">Study lab</span>
          <h1>What do you want to learn today?</h1>
          <p>Type a topic and get a clear study guide with practice questions, or bring your own notes and ask Mindspark to explain them. Ask follow-up questions any time.</p>
        </div>
        <dl className="lab-stats" aria-label="Your study lab so far">
          <div>
            <dt>Materials</dt>
            <dd>{materials.length}</dd>
          </div>
          <div>
            <dt>Questions</dt>
            <dd>{questions}</dd>
          </div>
          <div>
            <dt>Right so far</dt>
            <dd>{accuracy === null ? "—" : `${accuracy}%`}</dd>
          </div>
        </dl>
      </header>
      <Composer online={online} audience={audience} suggestions={topicSuggestions(profile?.selectedSubjectIds ?? [])} />
      <MaterialList materials={materials} />
    </section>
  );
}
