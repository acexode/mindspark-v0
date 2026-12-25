"use client";

import { useCurriculum } from "@/components/layout/curriculum-context";
import { useRouter } from "next/navigation";
import { useState, useTransition, type CSSProperties } from "react";
import { clearPlanner, savePlannerSettings } from "@/features/planner/server/actions";

interface Course {
  id: string;
  name: string;
  accent: string;
}

interface Props {
  level: "secondary" | "undergraduate";
  courses: Course[];
  today: string;
  initial: { examDate: string; subjectExamDates: Record<string, string>; dayMinutes: number[] } | null;
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const WEEKDAY = [30, 60, 90, 120, 180];
const WEEKEND = [60, 90, 120, 180, 240];

const minutesLabel = (m: number) => (m < 60 ? `${m} min` : `${m / 60} h`);
const longDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const daysUntil = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export function PlannerSetup({ level, courses, today, initial }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [examDate, setExamDate] = useState(initial?.examDate ?? "");
  const [perCourse, setPerCourse] = useState(Object.keys(initial?.subjectExamDates ?? {}).length > 0);
  const [courseDates, setCourseDates] = useState<Record<string, string>>(initial?.subjectExamDates ?? {});
  const initialDays = initial?.dayMinutes ?? [60, 60, 60, 60, 60, 120, 0];
  const [on, setOn] = useState(initialDays.map((m) => m > 0));
  const [weekday, setWeekday] = useState(initialDays.slice(0, 5).find((m) => m > 0) ?? 60);
  const [weekend, setWeekend] = useState(initialDays.slice(5).find((m) => m > 0) ?? 120);

  const dayMinutes = on.map((active, i) => (active ? (i < 5 ? weekday : weekend) : 0));
  const weekly = dayMinutes.reduce((n, m) => n + m, 0);
  const university = level === "undergraduate";
  const first = useCurriculum() === "igcse" ? "The first of your IGCSE papers" : "The first paper of WAEC, NECO";
  const complete = Boolean(examDate) && examDate > today && weekly > 0;
  const countdown = examDate && examDate > today ? daysUntil(today, examDate) : null;

  const submit = () =>
    start(async () => {
      setError(null);
      const result = await savePlannerSettings({ examDate, dayMinutes, subjectExamDates: perCourse ? courseDates : {} });
      if (result.ok) {
        router.push("/planner");
        router.refresh();
      } else setError(result.message);
    });

  const turnOff = () =>
    start(async () => {
      await clearPlanner();
      router.push("/planner");
      router.refresh();
    });

  return (
    <div className="setup">
      <div className="setup__steps">
        <fieldset className="setup-step">
          <legend>
            <span className="setup-step__n">1</span> {university ? "When your exams start" : "When your exam starts"}
          </legend>
          <p className="setup-step__hint">
            {university
              ? "Use the first day of the exam period. If your courses are examined on different days, add each one."
              : `${first} or your school exams. The closer it gets, the more the plan turns to revision.`}
          </p>
          <input className="input setup-date" type="date" min={today} value={examDate} onChange={(e) => setExamDate(e.target.value)} aria-label="Exam date" />
          {university && courses.length > 0 && (
            <>
              <label className="checkbox">
                <input type="checkbox" checked={perCourse} onChange={(e) => setPerCourse(e.target.checked)} />
                <span>My courses are examined on different days</span>
              </label>
              {perCourse && (
                <ul className="planner-course-dates">
                  {courses.map((c) => (
                    <li key={c.id} style={{ "--s": c.accent } as CSSProperties}>
                      <span className="utme-chip__dot" aria-hidden />
                      <span className="planner-course-dates__name">{c.name}</span>
                      <input
                        className="input"
                        type="date"
                        min={today}
                        value={courseDates[c.id] ?? examDate}
                        onChange={(e) => setCourseDates((cur) => ({ ...cur, [c.id]: e.target.value }))}
                        aria-label={`Exam date for ${c.name}`}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </fieldset>

        <fieldset className="setup-step">
          <legend>
            <span className="setup-step__n">2</span> The days you can study
          </legend>
          <p className="setup-step__hint">Leave a day off if you can. Rest is part of the plan.</p>
          <div className="planner-days" role="group" aria-label="Study days">
            {DAYS.map((d, i) => (
              <button
                key={d}
                type="button"
                className="planner-day-toggle"
                aria-pressed={on[i]}
                aria-label={DAY_NAMES[i]}
                onClick={() => setOn((cur) => cur.map((v, j) => (j === i ? !v : v)))}
              >
                {d}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="setup-step">
          <legend>
            <span className="setup-step__n">3</span> Time you can give it
          </legend>
          <p className="setup-step__hint">Be honest. A plan you keep beats a plan you abandon. Each session is 30 minutes.</p>
          <div className="setup-time">
            <span>{university ? "Weekdays" : "School days"}</span>
            <Segmented values={WEEKDAY} value={weekday} onChange={setWeekday} label="Time on weekdays" />
          </div>
          <div className="setup-time">
            <span>Weekends</span>
            <Segmented values={WEEKEND} value={weekend} onChange={setWeekend} label="Time at weekends" />
          </div>
        </fieldset>
      </div>

      <aside className="setup-summary" aria-label="Summary">
        <span className="setup-summary__label">Your week</span>
        <ol className="planner-summary-week">
          {dayMinutes.map((m, i) => (
            <li key={DAYS[i]} data-off={m === 0 || undefined}>
              <span>{DAYS[i]}</span>
              <i style={{ "--h": m / 240 } as CSSProperties} aria-hidden />
              <small>{m === 0 ? "Off" : minutesLabel(m)}</small>
            </li>
          ))}
        </ol>
        <dl>
          <div>
            <dt>Each week</dt>
            <dd>
              {minutesLabel(weekly)} · {weekly / 30} sessions
            </dd>
          </div>
          <div>
            <dt>Exam</dt>
            <dd>{examDate ? `${longDate(examDate)}${countdown !== null ? ` · ${countdown} days` : ""}` : "—"}</dd>
          </div>
        </dl>
        {error && (
          <p role="alert" className="setup-summary__error">
            {error}
          </p>
        )}
        <button type="button" className="btn btn--primary btn--lg btn--block" disabled={!complete || pending} onClick={submit}>
          {pending ? "Saving…" : initial ? "Save changes" : "Build my plan"}
        </button>
        <p className="setup-summary__fine">The plan is a suggestion. You can always study something else.</p>
        {initial && (
          <button type="button" className="planner-turn-off" onClick={turnOff} disabled={pending}>
            Turn the planner off
          </button>
        )}
      </aside>
    </div>
  );
}

function Segmented({ values, value, onChange, label }: { values: number[]; value: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {values.map((v) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} className="segmented__btn" onClick={() => onChange(v)}>
          {minutesLabel(v)}
        </button>
      ))}
    </div>
  );
}
