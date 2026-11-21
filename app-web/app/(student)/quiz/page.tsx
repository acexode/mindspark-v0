import { getQuestionsForSubject, getSubjects, idSlug } from "@/lib/content/loader";
import { filterQuestionsByClass, filterSubjectsForClass } from "@/lib/content/class-visibility";
import { EmptyState } from "@/components/ui/empty-state";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { QuizBuilder, type QuizMode, type QuizSubject } from "@/features/quiz/components/quiz-builder";

export const metadata = { title: "Quiz — Mindspark" };

/** Paper lengths; kept in step with MODES in app/(student)/quiz/[subject]/[mode]/page.tsx. */
const SUBJECT_QUIZ_LENGTH = 20;
const EXAM_MOCK_LENGTH = 40;

export default async function QuizPickerPage() {
  const profile = await readProfileOrDefault();
  const isUndergraduate = profile.educationLevel === "undergraduate";
  /** Undergraduate courses are never year-filtered — see lib/content/courses.ts. */
  const scoped = isUndergraduate
    ? getSubjects("undergraduate")
    : filterSubjectsForClass(getSubjects(profile.educationLevel), profile.classLevel);
  const counted = scoped
    .map((subject) => ({
      subject,
      count: filterQuestionsByClass(getQuestionsForSubject(subject.id), subject, profile.classLevel).length,
    }))
    .filter(({ count }) => count >= 5);

  if (counted.length === 0) {
    return (
      <section className="page">
        <EmptyState
          title="No quizzes available yet"
          description="A subject needs at least five questions before it can be quizzed."
          actionLabel="Browse the library"
          actionHref="/library"
        />
      </section>
    );
  }

  const chosen = (id: string) => profile.selectedSubjectIds.indexOf(id);
  // Enrolled subjects first, in the order the student chose them.
  const ordered = [...counted].sort((a, b) => {
    const ai = chosen(a.subject.id);
    const bi = chosen(b.subject.id);
    return (ai < 0 ? Infinity : ai) - (bi < 0 ? Infinity : bi);
  });

  const modesFor = (count: number): QuizMode[] => [
    { mode: "subject", label: isUndergraduate ? "Continuous assessment" : "Subject quiz", questionCount: Math.min(SUBJECT_QUIZ_LENGTH, count) },
    { mode: "exam", label: isUndergraduate ? "Mock exam" : "Exam mock", questionCount: Math.min(EXAM_MOCK_LENGTH, count) },
  ];
  const quizSubjects: QuizSubject[] = ordered.map(({ subject, count }) => ({
    slug: idSlug(subject.id),
    label: subject.courseCode ?? subject.name,
    name: subject.name,
    accent: subject.accentColor,
    questionCount: count,
    curricula: isUndergraduate ? [] : subject.curricula,
    modes: modesFor(count),
    mine: chosen(subject.id) >= 0,
  }));

  return (
    <section className="page quiz-picker">
      <header className="page-header">
        <div>
          <span className="eyebrow">{isUndergraduate ? "Assessments" : "Quiz"}</span>
          <h1>{isUndergraduate ? "Assess what you know" : "Test yourself under exam conditions"}</h1>
          <p>Pick a paper and a pace. The clock starts as soon as it opens.</p>
        </div>
        <ul className="quiz-rules" aria-label="How quizzes work">
          <li>
            <strong>Timed</strong>
            <span>Submits itself when time runs out</span>
          </li>
          <li>
            <strong>No hints</strong>
            <span>Feedback only after you submit</span>
          </li>
          <li>
            <strong>Full review</strong>
            <span>Every answer explained at the end</span>
          </li>
        </ul>
      </header>

      <QuizBuilder subjects={quizSubjects} undergraduate={isUndergraduate} />
    </section>
  );
}
