import { getQuestionsForSubject, getSubjects, idSlug } from "@/lib/content/loader";
import { filterQuestionsByClass, filterSubjectsForClass } from "@/lib/content/class-visibility";
import { buildSubjectOverview } from "@/lib/content/study-overview";
import { isIgcse } from "@/lib/domain/student/curriculum";
import { EmptyState } from "@/components/ui/empty-state";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { PracticeSubject } from "@/features/practice/components/practice-subject";
import { PracticePicker, type PracticeOption } from "@/features/practice/components/practice-picker";

export const metadata = { title: "Practice — Mindspark" };

/** Step 1 of the picker. Practice is never started without an explicit scope. */
export default async function PracticePickerPage() {
  const profile = await readProfileOrDefault();
  const isUndergraduate = profile.educationLevel === "undergraduate";
  const igcse = isIgcse(profile);
  /** Undergraduate courses are never year-filtered — see lib/content/courses.ts. */
  const scoped = isUndergraduate
    ? getSubjects("undergraduate")
    : filterSubjectsForClass(getSubjects(profile.educationLevel), profile.classLevel);
  const subjects = scoped.filter(
    (subject) => filterQuestionsByClass(getQuestionsForSubject(subject.id), subject, profile.classLevel).length > 0,
  );

  if (subjects.length === 0) {
    return (
      <section className="page">
        <EmptyState
          title="No practice questions available yet"
          description="Question banks have not been published for your level."
          actionLabel="Browse the library"
          actionHref="/library"
        />
      </section>
    );
  }

  // In the order the student chose them, not catalogue order.
  const mine = subjects
    .filter((s) => profile.selectedSubjectIds.includes(s.id))
    .sort((a, b) => profile.selectedSubjectIds.indexOf(a.id) - profile.selectedSubjectIds.indexOf(b.id));
  const others = subjects.filter((s) => !profile.selectedSubjectIds.includes(s.id));
  const overviews = mine.map((subject) => buildSubjectOverview(subject, profile));
  const options: PracticeOption[] = [
    ...overviews.map((overview, i) => ({
      slug: idSlug(mine[i].id),
      label: overview.label,
      name: overview.name,
      accent: overview.accent,
      hint: isUndergraduate ? `${overview.answeredCount} answered` : `${overview.clearedCount} of ${overview.topics.length} topics cleared`,
      mine: true,
    })),
    ...others.map((subject) => ({
      slug: idSlug(subject.id),
      label: subject.courseCode ?? subject.name,
      name: subject.name,
      accent: subject.accentColor,
      hint: "Not in your list",
      mine: false,
    })),
  ];
  const panels = Object.fromEntries(
    overviews.map((overview, i) => [idSlug(mine[i].id), <PracticeSubject key={overview.id} subject={overview} openModules={isUndergraduate || igcse} noun={isUndergraduate ? "course" : "subject"} />]),
  );

  return (
    <section className="page practice-page">
      <header className="page-header">
        <div>
          <span className="eyebrow">Practice</span>
          <h1>What would you like to practise?</h1>
          <p>
            {isUndergraduate
              ? "Every module is open — practise in whatever order suits you."
              : igcse
                ? "Every topic is open, so practise whichever you are doing at school."
                : "Work on your current topic in each subject. Clear it to unlock the next."}
          </p>
        </div>
      </header>

      <PracticePicker options={options} panels={panels} undergraduate={isUndergraduate} />
    </section>
  );
}
