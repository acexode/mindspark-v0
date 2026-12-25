"use client";

import { useActionState } from "react";
import { Buildings, Compass, GraduationCap, Notebook, Target, Trophy } from "@phosphor-icons/react";
import { saveTutorKey, type TutorKeyResult } from "@/features/profile/server/tutor-key-actions";
import type { Programme } from "@/lib/content/schema";
import { classLevelName } from "@/lib/domain/classes/labels";
import { classLadder, curriculumOfClass, examLabel, examTargetsOf, IGCSE_YEARS_HINT } from "@/lib/domain/student/curriculum";
import {
  type AgeBand,
  type EducationLevel,
  type LearningGoal,
} from "@/lib/domain/student/types";
import { withCurriculum, type WizardData } from "@/features/onboarding/lib/wizard-state";
import { CurriculumChoice } from "./curriculum-choice";

type Patch = (change: Partial<WizardData>) => void;

const AGE_BANDS: { value: AgeBand; label: string }[] = [
  { value: "12-13", label: "12–13" },
  { value: "14-16", label: "14–16" },
  { value: "17-20", label: "17–20" },
  { value: "21+", label: "21 or older" },
];

interface LevelStepProps {
  data: WizardData;
  patch: Patch;
  askName: boolean;
  onLevel: (level: EducationLevel) => void;
  /** Which IGCSE subjects are ready, in words, from the exam content. */
  igcseReady: string | null;
}

export function LevelStep({ data, patch, askName, onLevel, igcseReady }: LevelStepProps) {
  const curriculum = curriculumOfClass(data.classLevel);
  const igcse = curriculum === "igcse";
  return (
    <div className="wizard-fields">
      {askName && (
        <div className="field">
          <label className="field__label" htmlFor="wz-name">
            What should we call you?
          </label>
          <input id="wz-name" className="input" value={data.name} onChange={(e) => patch({ name: e.target.value })} autoComplete="given-name" />
        </div>
      )}
      <fieldset className="wizard-fieldset">
        <legend className="field__label">How do you study?</legend>
        <div className="wizard-cards two">
          {(
            [
              ["secondary", "Secondary school", "JSS1 to SS3, or Cambridge IGCSE", Notebook],
              ["undergraduate", "University", "A programme and its courses", GraduationCap],
            ] as const
          ).map(([value, title, hint, Icon]) => (
            <button key={value} type="button" role="radio" aria-checked={data.level === value} className={data.level === value ? "option-card is-on" : "option-card"} onClick={() => onLevel(value)}>
              <Icon size={26} aria-hidden />
              <span>
                <strong>{title}</strong>
                <small>{hint}</small>
              </span>
            </button>
          ))}
        </div>
      </fieldset>
      {data.level === "secondary" && <CurriculumChoice value={curriculum} onChange={(next) => patch(withCurriculum(data, next))} igcseReady={igcseReady} />}
      <div className="wizard-row">
        <div className="field">
          <label className="field__label" htmlFor="wz-class">
            {data.level === "secondary" ? "Class" : "Year of study"}
          </label>
          <select id="wz-class" className="select" value={data.classLevel} aria-describedby={igcse ? "wz-class-hint" : undefined} onChange={(e) => patch({ classLevel: e.target.value })}>
            {classLadder(data.classLevel).map((value) => (
              <option key={value} value={value}>
                {classLevelName(value)}
              </option>
            ))}
          </select>
          {igcse && (
            <p id="wz-class-hint" className="field__hint">
              {IGCSE_YEARS_HINT}
            </p>
          )}
        </div>
        <div className="field">
          <label className="field__label" htmlFor="wz-age">
            Age
          </label>
          <select id="wz-age" className="select" value={data.ageBand} onChange={(e) => patch({ ageBand: e.target.value as AgeBand })}>
            {AGE_BANDS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}

export function StudiesStep({ data, patch, programmes }: { data: WizardData; patch: Patch; programmes: Programme[] }) {
  if (data.level === "secondary") {
    return (
      <fieldset className="wizard-fieldset">
        <legend className="field__label">Which exams are you preparing for?</legend>
        <div className="wizard-chips">
          {examTargetsOf(curriculumOfClass(data.classLevel)).map((target) => {
            const on = data.examTargets.includes(target);
            return (
              <button
                key={target}
                type="button"
                aria-pressed={on}
                className={on ? "chip is-selected" : "chip"}
                onClick={() => patch({ examTargets: on ? data.examTargets.filter((t) => t !== target) : [...data.examTargets, target] })}
              >
                {examLabel(target)}
              </button>
            );
          })}
        </div>
        <p className="field__hint">Optional. Leave blank if you are studying for school only.</p>
      </fieldset>
    );
  }
  return (
    <div className="wizard-fields">
      <div className="field">
        <label className="field__label" htmlFor="wz-institution">
          <Buildings size={16} aria-hidden /> Institution (optional)
        </label>
        <input id="wz-institution" className="input" placeholder="University name" value={data.institution} onChange={(e) => patch({ institution: e.target.value })} />
      </div>
      <div className="wizard-row">
        <div className="field">
          <label className="field__label" htmlFor="wz-programme">
            Programme
          </label>
          <select id="wz-programme" className="select" value={data.programmeId} onChange={(e) => patch({ programmeId: e.target.value, selectedSubjects: [] })}>
            {programmes.length === 0 && <option value="">No programmes published yet</option>}
            {programmes.map((programme) => (
              <option key={programme.slug} value={programme.slug}>
                {programme.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="field__label" htmlFor="wz-semester">
            Semester
          </label>
          <select id="wz-semester" className="select" value={data.semester} onChange={(e) => patch({ semester: Number(e.target.value) as 1 | 2 })}>
            <option value={1}>Semester 1</option>
            <option value={2}>Semester 2</option>
          </select>
        </div>
      </div>
    </div>
  );
}

export function GoalStep({ data, patch }: { data: WizardData; patch: Patch }) {
  const goals: { value: LearningGoal; title: string; hint: string; Icon: typeof Target }[] = [
    { value: "foundations", title: "Build strong foundations", hint: "Understand the basics properly before moving on", Icon: Compass },
    { value: "school", title: "Improve school performance", hint: "Keep up with, and get ahead of, your classes", Icon: Notebook },
    { value: "exam", title: "Prepare for an exam", hint: "Practise under exam conditions", Icon: Target },
    ...(data.level === "undergraduate" ? [{ value: "research" as const, title: "Go deeper for research", hint: "Work beyond the syllabus", Icon: Trophy }] : []),
  ];
  return (
    <div className="wizard-cards" role="radiogroup" aria-label="Your main goal">
      {goals.map(({ value, title, hint, Icon }) => (
        <button key={value} type="button" role="radio" aria-checked={data.goal === value} className={data.goal === value ? "option-card is-on" : "option-card"} onClick={() => patch({ goal: value })}>
          <Icon size={26} aria-hidden />
          <span>
            <strong>{title}</strong>
            <small>{hint}</small>
          </span>
        </button>
      ))}
    </div>
  );
}

const NO_RESULT: TutorKeyResult | null = null;

/** Optional. The key is saved to the student's own profile only, so this step needs the profile saved first. */
export function TutorStep() {
  const [result, action, pending] = useActionState(saveTutorKey, NO_RESULT);
  return (
    <div className="wizard-fields">
      <p className="wizard-note">
        The tutor already works offline on this laptop. If you want faster, fuller answers when you are online, you can use a free online model with your own
        key from groq.com. Your key is kept on this laptop and only used for your questions.
      </p>
      <form action={action} className="wizard-keyform">
        <div className="field">
          <label className="field__label" htmlFor="wz-key">
            Groq API key (optional)
          </label>
          <input id="wz-key" name="apiKey" type="password" className="input" autoComplete="off" spellCheck={false} placeholder="gsk_…" />
        </div>
        <button type="submit" className="btn btn--secondary" disabled={pending}>
          {pending ? "Checking…" : "Save key"}
        </button>
      </form>
      {result && (
        <p className={result.ok ? "banner banner--success" : "banner banner--error"} role="status">
          {result.message}
        </p>
      )}
    </div>
  );
}
