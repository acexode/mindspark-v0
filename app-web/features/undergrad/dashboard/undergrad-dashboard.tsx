import Link from "next/link";
import type { Route } from "next";
import type { ReactNode } from "react";
import { ArrowRight, Clock, Target } from "@phosphor-icons/react/dist/ssr";
import { getLesson, getSubject, getSubtopic } from "@/lib/content/loader";
import { learnHref, practiceHref, subjectHref } from "@/lib/content/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { Sparkline } from "@/components/ui/week-chart";
import { greeting, localDate, localHour, previousWeekAnswered, weekDays, weekTotals } from "@/lib/domain/student/activity";
import type { StudentProfile } from "@/lib/domain/student/types";
import { courseCompletion, relativeStudyLabel, weakUnits } from "../lib/course-stats";
import { HomeAlsoLine } from "@/features/home/components/home-also";
import { CourseList, type CourseRow } from "./course-list";
import { MistakesDueStrip } from "@/features/mistakes/components/mistakes-due-strip";
import { withoutRunningTest } from "@/lib/server/classes/held-back";
import { dueMistakeCount } from "@/lib/server/mistakes/view";
import { TodayPlanCard } from "@/features/planner/components/today-plan-card";
import { showWeekPlan } from "@/lib/server/planner/service";

function programmeLine(profile: StudentProfile): string {
  return [profile.programme, profile.classLevel.replace("Year", "Year "), `Semester ${profile.currentSemester ?? 1}`].filter(Boolean).join(" · ");
}

/** `welcome` is the welcome-back card, built by the page (it reads the evidence log), shown under the mistakes strip. */
export async function UndergradDashboard({ profile, welcome }: { profile: StudentProfile; welcome?: ReactNode }) {
  const courses = profile.selectedSubjectIds.map((id) => getSubject(id)).filter((s) => s !== null);
  const name = profile.preferredName;
  const title = name ? `${greeting(localHour())}, ${name}` : greeting(localHour());

  if (courses.length === 0) {
    return (
      <section className="page">
        <header className="page-header">
          <div>
            <span className="eyebrow">{programmeLine(profile)}</span>
            <h1>{title}</h1>
          </div>
        </header>
        <EmptyState
          title="Enrol in your first course"
          description="Pick the courses on your programme and we will build your semester worklist."
          actionLabel="Browse courses"
          actionHref="/library"
        />
      </section>
    );
  }

  const totalUnits = courses.reduce((sum, c) => sum + (c.creditUnits ?? 0), 0);

  let continueCourseId: string | null = null;
  let latest = 0;
  for (const course of courses) {
    const stamp = profile.lastStudiedAt[course.id];
    if (stamp && new Date(stamp).getTime() > latest) {
      latest = new Date(stamp).getTime();
      continueCourseId = course.id;
    }
  }
  const continueSubtopicId = continueCourseId ? profile.lastVisited[continueCourseId] : undefined;
  const continueEntry = continueSubtopicId ? getSubtopic(continueSubtopicId) : null;
  const continueMinutes = continueEntry ? getLesson(continueEntry.subtopic.id)?.estimatedMinutes : undefined;
  const continueIndex = continueEntry ? [...continueEntry.topic.subtopics].sort((a, b) => a.order - b.order).findIndex((s) => s.id === continueEntry.subtopic.id) + 1 : 0;

  const today = localDate();
  const days = weekDays(profile.activity, today);
  const week = weekTotals(days);
  const delta = week.answered - previousWeekAnswered(profile.activity, today);

  const weak = weakUnits(courses, profile.mastery, practiceHref, 1)[0];

  const rows: CourseRow[] = courses.map((course) => ({
    id: course.id,
    code: course.courseCode ?? null,
    name: course.name,
    units: course.creditUnits ?? null,
    accent: course.accentColor,
    href: subjectHref(course),
    percent: courseCompletion(course, profile.mastery).percent,
    lastAt: profile.lastStudiedAt[course.id] ?? null,
    lastLabel: relativeStudyLabel(profile.lastStudiedAt[course.id]),
  }));

  return (
    <section className="page dashboard">
      <header className="page-header">
        <div>
          <span className="eyebrow">{programmeLine(profile)}</span>
          <h1>{title}</h1>
        </div>
      </header>

      <MistakesDueStrip due={dueMistakeCount(await withoutRunningTest(profile))} />

      {welcome}

      <div className="dashboard-top">
        {continueEntry ? (
          <article className="card subject dashboard-continue" style={{ ["--s" as string]: continueEntry.subject.accentColor }}>
            <div className="dashboard-continue__text">
              <span className="eyebrow">
                Continue · {continueEntry.subject.courseCode ?? continueEntry.subject.shortName} {continueEntry.subject.courseCode ? continueEntry.subject.name : ""}
              </span>
              <h2 className="heading-3">{continueEntry.subtopic.name}</h2>
              <p className="text-sm text-muted dashboard-continue__meta">
                <span>
                  Unit {continueIndex} of {continueEntry.topic.subtopics.length}
                </span>
                {continueMinutes && (
                  <span>
                    <Clock size={14} aria-hidden /> {continueMinutes} min read
                  </span>
                )}
              </p>
            </div>
            <Link className="btn btn--primary" href={learnHref(continueEntry.subject, continueEntry.topic, continueEntry.subtopic) as Route}>
              Resume <ArrowRight size={18} aria-hidden />
            </Link>
          </article>
        ) : (
          <article className="card dashboard-continue">
            <div className="dashboard-continue__text">
              <span className="eyebrow">Start here</span>
              <h2 className="heading-3">Open your first course</h2>
              <p className="text-sm text-muted">Your place is remembered as soon as you open a lesson.</p>
            </div>
            <Link className="btn btn--primary" href={subjectHref(courses[0]) as Route}>
              Open {courses[0].courseCode ?? courses[0].shortName} <ArrowRight size={18} aria-hidden />
            </Link>
          </article>
        )}

        <section className="card dashboard-week" aria-label="This week">
          <div>
            <span className="eyebrow">This week</span>
            <div className="heading-2 text-num">
              {week.answered} <span className="dashboard-week__unit">answered</span>
            </div>
            <div className="text-xs text-muted">
              {week.answered === 0 && delta === 0 ? "Nothing yet this week" : `${delta >= 0 ? "+" : ""}${delta} vs last week`}
              {week.accuracy !== null && ` · ${week.accuracy}% correct`}
            </div>
          </div>
          <Sparkline days={days} />
        </section>

        <section className="card dashboard-attention" aria-label="Needs attention">
          <span className="eyebrow">Needs attention</span>
          {weak ? (
            <>
              <h2 className="heading-4">{weak.subtopicName}</h2>
              <p className="text-sm text-muted">
                {weak.courseLabel} · {weak.score}% so far
              </p>
              <Link href={weak.practiceHref as Route} className="dashboard-attention__link">
                <Target size={16} aria-hidden /> Practise now
              </Link>
            </>
          ) : (
            <>
              <h2 className="heading-4">Nothing is slipping</h2>
              <p className="text-sm text-muted">Units you score under 50% in will show up here.</p>
            </>
          )}
        </section>
      </div>

      <div className="dashboard-plan">
        <TodayPlanCard plan={(await showWeekPlan(profile)).plan} />
      </div>

      <section className="dashboard-courses" aria-labelledby="semester-title">
        <CourseList
          rows={rows}
          title="This semester"
          summary={`${courses.length} course${courses.length === 1 ? "" : "s"} · ${totalUnits} unit${totalUnits === 1 ? "" : "s"}`}
        />
        <HomeAlsoLine also={{ text: "Revising with course mates?", label: "Play a live team game in the Arena", href: "/arena" }} />
      </section>
    </section>
  );
}
