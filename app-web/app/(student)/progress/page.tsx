import Link from "next/link";
import { Lightning, Lock, Medal, Printer, TrendUp } from "@phosphor-icons/react/dist/ssr";
import { getSubject, getSubjects, idSlug } from "@/lib/content/loader";
import { practiceHref } from "@/lib/content/navigation";
import { buildSubjectOverview } from "@/lib/content/study-overview";
import { scopeSubjectForStudent } from "@/lib/content/courses";
import { getRecord } from "@/lib/domain/mastery/mastery";
import { EmptyState } from "@/components/ui/empty-state";
import { WeekChart } from "@/components/ui/week-chart";
import { readProfileOrDefault } from "@/lib/server/profile/store";
import { bestStreak, localDate, previousWeekAnswered, studyStreak, weekDays, weekTotals } from "@/lib/domain/student/activity";
import { experienceFor } from "@/lib/domain/student/experience";
import { levelProgress } from "@/lib/domain/student/level";
import { milestones, nextMilestoneHint } from "@/lib/domain/student/milestones";
import { courseCompletion } from "@/features/undergrad/lib/course-stats";
import { ProgressHighlights, type PractisedUnit } from "@/features/progress/components/progress-highlights";
import { ProgressSubject } from "@/features/progress/components/progress-subject";
import { CalibrationCard } from "@/features/progress/components/calibration-card";
import { readCalibration } from "@/lib/server/confidence/calibration";

export const metadata = { title: "Progress — Mindspark" };

export default async function ProgressPage() {
  const profile = await readProfileOrDefault();
  const experience = experienceFor(profile);
  const isUndergraduate = profile.educationLevel === "undergraduate";
  const subjects = (
    profile.selectedSubjectIds.length > 0
      ? profile.selectedSubjectIds.map((id) => getSubject(id)).filter((s) => s !== null)
      : getSubjects(profile.educationLevel)
  ).map((subject) => scopeSubjectForStudent(subject, profile.classLevel, profile.educationLevel));

  if (subjects.length === 0) {
    return (
      <section className="page">
        <EmptyState
          title="No progress yet"
          description="Choose subjects and complete a lesson to start building mastery."
          actionLabel="Browse the library"
          actionHref="/library"
        />
      </section>
    );
  }

  const overviews = subjects.map((subject) => buildSubjectOverview(subject, profile));
  const practised: PractisedUnit[] = subjects.flatMap((subject) =>
    subject.topics.flatMap((topic) =>
      topic.subtopics
        .map((subtopic) => ({ subtopic, record: getRecord(profile.mastery, subtopic.id) }))
        .filter(({ record }) => record.evidenceCount > 0)
        .map(({ subtopic, record }) => ({
          record,
          name: subtopic.name,
          context: `${subject.courseCode ?? subject.name} · ${topic.name}`,
          practiceHref: `${practiceHref(subject, topic)}?subtopic=${idSlug(subtopic.id)}`,
        })),
    ),
  );

  const totals = {
    subtopics: overviews.reduce((sum, o) => sum + o.subtopicCount, 0),
    practised: overviews.reduce((sum, o) => sum + o.practisedSubtopicCount, 0),
    answered: overviews.reduce((sum, o) => sum + o.answeredCount, 0),
  };

  const today = localDate();
  const days = weekDays(profile.activity, today);
  const week = weekTotals(days);
  const delta = week.answered - previousWeekAnswered(profile.activity, today);
  const masteredUnits = practised.filter((u) => u.record.state === "mastered").length;
  const goalInput = { answered: totals.answered, streak: studyStreak(profile.activity, today), bestStreak: bestStreak(profile.activity), masteredUnits };
  const goals = milestones(goalInput);
  const hint = nextMilestoneHint(goals, goalInput);
  const level = levelProgress(profile.xp);
  const calibration = await readCalibration();
  const unitWord = isUndergraduate ? "units" : "subtopics";
  const noun = isUndergraduate ? "course" : "subject";

  const headline =
    totals.practised > 0
      ? `You have practised ${totals.practised} of ${totals.subtopics} ${unitWord}`
      : "Your progress starts with the first question";

  return (
    <section className="page progress-page">
      <header className="page-header">
        <div>
          <span className="eyebrow">Progress</span>
          <h1>{headline}</h1>
          <p>Mastery is earned from correct reasoning, not time on screen.</p>
        </div>
        <div className="header-actions">
          <Link className="btn btn--secondary" href="/report">
            <Printer size={18} aria-hidden /> Progress report
          </Link>
        </div>
      </header>

      <div className="progress-top">
        <section className="card card--padded" aria-labelledby="week-title">
          <div className="progress-card__head">
            <h2 id="week-title" className="heading-4">
              Questions answered this week
            </h2>
            <span className="heading-3 text-num">{week.answered}</span>
            {(week.answered > 0 || delta !== 0) && (
              <span className={delta >= 0 ? "badge badge--success" : "badge"}>
                <TrendUp size={14} aria-hidden /> {delta >= 0 ? "+" : ""}
                {delta} vs last week
              </span>
            )}
          </div>
          <WeekChart days={days} />
          <p className="text-xs text-muted">
            {week.accuracy !== null ? `${week.accuracy}% of this week's answers were correct. ` : "Answer a question to start the chart. "}
            {week.lessons > 0 && `${week.lessons} lesson${week.lessons === 1 ? "" : "s"} opened.`}
          </p>
        </section>

        {experience.gamification ? (
          <section className="card card--padded" aria-labelledby="goals-title">
            <div className="progress-card__head">
              <h2 id="goals-title" className="heading-4">
                Milestones
              </h2>
              <span className="badge badge--xp">
                <Lightning size={14} weight="fill" aria-hidden /> Level {level.level} · {profile.xp.toLocaleString("en")} XP
              </span>
            </div>
            <ul className="milestones">
              {goals.map((goal) => (
                <li key={goal.id} className={goal.earned ? "milestone" : "milestone is-locked"}>
                  <span className="milestone__medal" aria-hidden>
                    {goal.earned ? <Medal size={26} weight="fill" /> : <Lock size={22} />}
                  </span>
                  <span className="text-xs">{goal.label}</span>
                  <span className="text-xs text-muted">{goal.progress}</span>
                </li>
              ))}
            </ul>
            {hint && <p className="banner banner--info">{hint}</p>}
          </section>
        ) : (
          <section className="card card--padded" aria-labelledby="glance-title">
            <h2 id="glance-title" className="heading-4">
              At a glance
            </h2>
            <dl className="progress-glance">
              <div>
                <dt>Units practised</dt>
                <dd>
                  {totals.practised}
                  <span>/{totals.subtopics}</span>
                </dd>
              </div>
              <div>
                <dt>Questions answered</dt>
                <dd>{totals.answered}</dd>
              </div>
              <div>
                <dt>Units mastered</dt>
                <dd>{masteredUnits}</dd>
              </div>
            </dl>
          </section>
        )}
      </div>

      {calibration && <CalibrationCard data={calibration} />}

      <section className="card card--padded" aria-labelledby="rings-title">
        <h2 id="rings-title" className="heading-4">
          {isUndergraduate ? "Completion" : "Mastery"} by {noun}
        </h2>
        <ul className="rings">
          {overviews.map((overview, i) => {
            const percent = isUndergraduate ? courseCompletion(subjects[i], profile.mastery).percent : overview.mastery.score;
            return (
              <li key={overview.id} className="subject" style={{ ["--s" as string]: overview.accent }}>
                <span className="progress-ring-wrap">
                  <span className="progress-ring" style={{ ["--p" as string]: percent }} role="img" aria-label={`${percent}%`} />
                  <b>{percent}%</b>
                </span>
                <a className="text-sm rings__name" href={`/library/${overview.slug}`}>
                  {overview.label}
                </a>
                <span className="text-xs text-muted">{overview.answeredCount > 0 ? `${overview.answeredCount} answered` : "not started"}</span>
              </li>
            );
          })}
        </ul>
      </section>

      {practised.length > 0 ? (
        <ProgressHighlights units={practised} />
      ) : (
        <p className="progress-intro">
          Your mastery appears here as you practise. Each subtopic moves from <em>exploring</em> to <em>mastered</em> as you
          answer its questions correctly.
        </p>
      )}

      <h2 className="heading-3 progress-subjects-title">By {noun}</h2>
      <div className="progress-subjects">
        {overviews.map((overview, i) => (
          <ProgressSubject
            key={overview.id}
            subject={overview}
            completion={isUndergraduate ? courseCompletion(subjects[i], profile.mastery).percent : null}
          />
        ))}
      </div>
    </section>
  );
}
