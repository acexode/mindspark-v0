"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import type { CSSProperties } from "react";
import { Check } from "@phosphor-icons/react";
import { saveUtmeSetup } from "@/features/utme/server/setup-actions";

interface SubjectOption {
  subjectId: string;
  name: string;
  accent: string;
  ready: boolean;
}

interface CourseOption {
  id: string;
  name: string;
  faculty: string;
  subjectIds: string[];
  ready: boolean;
}

interface Props {
  courses: CourseOption[];
  subjects: SubjectOption[];
  english: { subjectId: string; name: string; accent: string };
  englishReady: boolean;
  note: string;
  initial: { courseId?: string; subjectIds: string[]; examDate: string; weekdayMinutes: number; weekendMinutes: number };
  editing: boolean;
}

const WEEKDAY = [20, 30, 45, 60, 90];
const WEEKEND = [30, 45, 60, 90, 120];
const CUSTOM = "custom";

export function SetupForm({ courses, subjects, english, englishReady, note, initial, editing }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [courseId, setCourseId] = useState<string>(initial.courseId ?? (initial.subjectIds.length ? CUSTOM : ""));
  const [custom, setCustom] = useState<string[]>(initial.subjectIds);
  const [examDate, setExamDate] = useState(initial.examDate);
  const [weekday, setWeekday] = useState(initial.weekdayMinutes);
  const [weekend, setWeekend] = useState(initial.weekendMinutes);

  const course = courses.find((c) => c.id === courseId);
  const chosen = course ? course.subjectIds : courseId === CUSTOM ? custom : [];
  const nameOf = useMemo(() => new Map(subjects.map((s) => [s.subjectId, s])), [subjects]);
  const complete = englishReady && chosen.length === 3 && chosen.every((id) => nameOf.get(id)?.ready) && Boolean(examDate);

  const toggle = (id: string) => setCustom((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length < 3 ? [...cur, id] : cur));

  const submit = () =>
    start(async () => {
      setError(null);
      const result = await saveUtmeSetup({ courseId: course?.id, subjectIds: chosen, examDate, weekdayMinutes: weekday, weekendMinutes: weekend });
      if (result.ok) {
        router.push("/utme");
        router.refresh();
      } else setError(result.message);
    });

  return (
    <div className="setup">
      <div className="setup__steps">
        <fieldset className="setup-step">
          <legend>
            <span className="setup-step__n">1</span> The course you want
          </legend>
          <p className="setup-step__hint">It decides your three subjects. Use of English is compulsory for everyone.</p>
          <div className="course-grid" role="radiogroup" aria-label="Course">
            {courses.map((c) => (
              <button
                type="button"
                role="radio"
                aria-checked={courseId === c.id}
                disabled={!c.ready}
                key={c.id}
                className="course-tile"
                onClick={() => setCourseId(c.id)}
              >
                <span className="course-tile__faculty">{c.ready ? c.faculty : "Coming soon"}</span>
                <span className="course-tile__name">{c.name}</span>
                <span className="course-tile__subjects">
                  {c.subjectIds.map((id) => (
                    <i key={id} style={{ "--s": nameOf.get(id)?.accent } as CSSProperties}>
                      {nameOf.get(id)?.name ?? id}
                    </i>
                  ))}
                </span>
                {courseId === c.id && <Check className="course-tile__check" size={18} weight="bold" aria-hidden="true" />}
              </button>
            ))}
            <button type="button" role="radio" aria-checked={courseId === CUSTOM} className="course-tile course-tile--custom" onClick={() => setCourseId(CUSTOM)}>
              <span className="course-tile__faculty">Something else</span>
              <span className="course-tile__name">I’ll pick my own three</span>
              <span className="course-tile__subjects"><i>From your JAMB brochure</i></span>
              {courseId === CUSTOM && <Check className="course-tile__check" size={18} weight="bold" aria-hidden="true" />}
            </button>
          </div>
          {courseId === CUSTOM && (
            <div className="subject-picks" aria-label="Choose three subjects">
              {subjects.map((s) => (
                <label key={s.subjectId} className="subject-pick" data-disabled={!s.ready || undefined} style={{ "--s": s.accent } as CSSProperties}>
                  <input type="checkbox" checked={custom.includes(s.subjectId)} disabled={!s.ready || (!custom.includes(s.subjectId) && custom.length >= 3)} onChange={() => toggle(s.subjectId)} />
                  <span>{s.name}</span>
                  {!s.ready && <small>Soon</small>}
                </label>
              ))}
            </div>
          )}
          <p className="setup-step__note">{note}</p>
        </fieldset>

        <fieldset className="setup-step">
          <legend>
            <span className="setup-step__n">2</span> Your exam date
          </legend>
          <p className="setup-step__hint">JAMB usually holds the UTME in mid-April, sometimes in March. Change it when your date is announced.</p>
          <input className="input setup-date" type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} aria-label="Exam date" />
        </fieldset>

        <fieldset className="setup-step">
          <legend>
            <span className="setup-step__n">3</span> Time you can give it
          </legend>
          <p className="setup-step__hint">Be realistic. A plan you keep beats a plan you abandon. You can change this any time.</p>
          <div className="setup-time">
            <span>School days</span>
            <Segmented values={WEEKDAY} value={weekday} onChange={setWeekday} label="Minutes on school days" />
          </div>
          <div className="setup-time">
            <span>Weekends</span>
            <Segmented values={WEEKEND} value={weekend} onChange={setWeekend} label="Minutes at weekends" />
          </div>
        </fieldset>
      </div>

      <aside className="setup-summary" aria-label="Summary">
        <span className="setup-summary__label">Your UTME</span>
        <ul>
          <li style={{ "--s": english.accent } as CSSProperties}>
            <span className="utme-chip__dot" /> {english.name} <small>60 questions</small>
          </li>
          {[0, 1, 2].map((i) => {
            const s = nameOf.get(chosen[i]);
            return (
              <li key={i} style={{ "--s": s?.accent } as CSSProperties} data-empty={!s || undefined}>
                <span className="utme-chip__dot" /> {s?.name ?? "Choose a subject"} {s && <small>40 questions</small>}
              </li>
            );
          })}
        </ul>
        <dl>
          <div>
            <dt>Exam</dt>
            <dd>{examDate ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${examDate}T00:00:00Z`)) : "—"}</dd>
          </div>
          <div>
            <dt>Daily</dt>
            <dd>
              {weekday} min · {weekend} at weekends
            </dd>
          </div>
        </dl>
        {error && <p role="alert" className="setup-summary__error">{error}</p>}
        <button type="button" className="btn btn--primary btn--lg btn--block" disabled={!complete || pending} onClick={submit}>
          {pending ? "Saving…" : editing ? "Save changes" : "Build my plan"}
        </button>
        {editing && <p className="setup-summary__fine">Changing subjects means a new diagnostic for the new ones.</p>}
      </aside>
    </div>
  );
}

function Segmented({ values, value, onChange, label }: { values: number[]; value: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {values.map((v) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} className="segmented__btn" onClick={() => onChange(v)}>
          {v < 60 ? `${v} min` : `${v / 60}${v % 60 ? `.${(v % 60) / 6}` : ""} h`}
        </button>
      ))}
    </div>
  );
}
