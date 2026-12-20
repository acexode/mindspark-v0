import Link from "next/link";
import { redirect } from "next/navigation";
import type { CSSProperties } from "react";
import { getUtmeContent } from "@/lib/content/utme";
import { minutesFor } from "@/lib/domain/utme/scoring";
import { StartMockButton } from "@/features/utme/components/start-mock-button";
import { SubjectIcon } from "@/features/utme/components/subject-icon";
import { utmeAccess } from "@/lib/server/utme/access";
import { activeMock } from "@/lib/server/utme/mock-store";
import { subjectMeta } from "@/lib/server/utme/service";

export const metadata = { title: "Mock exams — Mindspark" };

export default async function MockStartPage() {
  const access = await utmeAccess();
  if (!access.ok) redirect("/utme");
  const state = access.profile.utme;
  if (!state) redirect("/utme/setup");
  const running = await activeMock(access.profileId);
  const exam = getUtmeContent().exam;
  const subjects = state.subjectIds.map(subjectMeta);
  const total = subjects.reduce((n, s) => n + s.questionCount, 0);

  return (
    <section className="page utme">
      <header className="utme-head">
        <div>
          <span className="eyebrow">Mock exams</span>
          <h1>Practise under exam conditions</h1>
        </div>
        <Link className="utme-chip" href="/utme">
          ← Back to UTME
        </Link>
      </header>

      {running && (
        <div className="card utme-next">
          <div>
            <h2>You have a mock in progress</h2>
            <p>The clock kept running while you were away. Finish it before starting another.</p>
          </div>
          <Link className="btn btn--primary btn--lg" href={`/utme/mock/${running.id}`}>
            Resume
          </Link>
        </div>
      )}

      <div className="mock-options">
        <article className="card mock-option mock-option--feature">
          <span className="utme-card__kicker">Full paper</span>
          <h2>All four subjects</h2>
          <p>
            {total} questions in {exam?.durationMinutes ?? 120} minutes, laid out the way JAMB sets them. Use of English follows its fixed sections.
          </p>
          <ul className="mock-option__facts">
            <li>No marks are taken off for wrong answers</li>
            <li>Your answers save as you go</li>
            <li>The clock keeps running if you close the tab</li>
          </ul>
          {!running && <StartMockButton kind="full" label="Start the full mock" size="lg" />}
        </article>

        <div className="mock-option-list">
          <article className="card mock-option">
            <span className="utme-card__kicker">Diagnostic</span>
            <h2>15 questions per subject</h2>
            <p>{minutesFor(state.subjectIds.length * 15, exam?.durationMinutes)} minutes. Retake it if your targets feel wrong; they reset from the result.</p>
            {!running && <StartMockButton kind="diagnostic" label="Take the diagnostic" variant="secondary" />}
          </article>
          {subjects.map((s) => (
            <article className="card mock-option mock-option--subject subject" key={s.subjectId} style={{ "--s": s.accent } as CSSProperties}>
              <span className="target-row__icon">
                <SubjectIcon name={s.icon} />
              </span>
              <div>
                <h2>{s.name}</h2>
                <p>
                  {s.questionCount} questions · {minutesFor(s.questionCount, exam?.durationMinutes)} min
                </p>
              </div>
              {!running && <StartMockButton kind="subject" subjectId={s.subjectId} label="Start" variant="secondary" />}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
