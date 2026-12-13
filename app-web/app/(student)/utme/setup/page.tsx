import { redirect } from "next/navigation";
import { getUtmeContent, readyUtmeSubjects } from "@/lib/content/utme";
import { defaultExamDate } from "@/lib/domain/utme/evidence";
import { SetupForm } from "@/features/utme/components/setup-form";
import { UtmeGate } from "@/features/utme/components/utme-gate";
import { utmeAccess } from "@/lib/server/utme/access";
import { subjectMeta, todayIso } from "@/lib/server/utme/service";

export const metadata = { title: "Set up UTME prep — Mindspark" };

export default async function UtmeSetupPage() {
  const access = await utmeAccess();
  if (!access.ok) {
    if (access.reason === "no-account") return <UtmeGate />;
    redirect(access.status === 401 ? "/signup" : "/home");
  }

  const content = getUtmeContent();
  const english = content.exam?.compulsorySubjectId ?? "sec.english";
  const ready = new Set(readyUtmeSubjects(content).map((s) => s.subjectId));
  const allSubjects = (content.exam?.subjects ?? []).filter((s) => s.subjectId !== english).map((s) => ({ ...subjectMeta(s.subjectId), ready: ready.has(s.subjectId) }));
  const courses = (content.combinations?.courses ?? []).map((c) => ({ ...c, ready: c.subjectIds.every((id) => ready.has(id)) }));
  const state = access.profile.utme;

  return (
    <section className="page utme">
      <header className="utme-head">
        <div>
          <span className="eyebrow">{state ? "UTME prep settings" : "Set up UTME prep"}</span>
          <h1>{state ? "Your subjects and plan" : "Three quick choices, then your plan"}</h1>
        </div>
      </header>
      <SetupForm
        courses={courses}
        subjects={allSubjects}
        english={subjectMeta(english)}
        englishReady={ready.has(english)}
        note={content.combinations?.note ?? ""}
        initial={{
          courseId: state?.courseId,
          subjectIds: state?.subjectIds.filter((id) => id !== english) ?? [],
          examDate: state?.examDate ?? defaultExamDate(access.profile.classLevel, todayIso(), content.exam?.defaultExamMonthDay),
          weekdayMinutes: state?.minutesPerDay.weekday ?? 45,
          weekendMinutes: state?.minutesPerDay.weekend ?? 90,
        }}
        editing={Boolean(state)}
      />
    </section>
  );
}
