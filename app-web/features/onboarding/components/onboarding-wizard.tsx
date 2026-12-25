"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ArrowLeft, ArrowRight, CheckCircle } from "@phosphor-icons/react";
import { saveOnboarding } from "@/features/learning/server/actions";
import { logOut } from "@/features/auth/server/actions";
import { LeaveForm } from "@/features/offline/components/leave-form";
import { subjectsForClass, type SelectableSubject } from "@/features/onboarding/lib/selectable-subjects";
import {
  clearDraft,
  defaultWizardData,
  LAST_STEP,
  loadDraft,
  SAVE_STEP,
  saveDraft,
  STEP_TITLES,
  stepError,
  type WizardData,
} from "@/features/onboarding/lib/wizard-state";
import { isIgcse } from "@/lib/domain/student/curriculum";
import type { Programme } from "@/lib/content/schema";
import type { EducationLevel } from "@/lib/domain/student/types";
import { CoursesStep } from "./courses-step";
import { GoalStep, LevelStep, StudiesStep, TutorStep } from "./wizard-steps";
import { WizardDone } from "./wizard-done";
import { ImportEntry } from "./import-entry";

interface OnboardingWizardProps {
  subjects: SelectableSubject[];
  programmes: Programme[];
  /** What sign-up already told us. A guest has no name yet, so the first step asks for it. */
  initial: { name: string; level: EducationLevel; isGuest: boolean; signedIn: boolean };
  /** Where the finished wizard leads: Home, or the joining link of the class or room they were invited to. */
  startAt: string;
  igcseReady: string | null;
  /** Whose saved topics this device may hold (lib/server/offline/owner.ts): they go when the student logs out. */
  deviceOwner: string | null;
}

const STEP_BLURBS = [
  "Tell us where you are so we can show the right material.",
  "A little about what you are studying.",
  "Pick everything you are taking. You can add more later.",
  "What matters most to you right now?",
  "An optional extra for faster answers.",
  "Your learning path is ready.",
];

/** One group of questions per step, with Back and Continue pinned to the edges and every answer kept as a local draft. */
export function OnboardingWizard({ subjects, programmes, initial, startAt, igcseReady, deviceOwner }: OnboardingWizardProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [step, setStep] = useState(1);
  const [data, setData] = useState<WizardData>(() => defaultWizardData(initial.level, initial.name, programmes[0]?.slug ?? ""));
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [announce, setAnnounce] = useState("");

  // Resume where the student left off, unless they have since changed which kind of student they are.
  // Only once: saving the profile re-renders the page with a new name, and that must not rewind the wizard.
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current) return;
    resumed.current = true;
    const draft = loadDraft();
    if (draft && draft.data.level === initial.level) {
      setData({ ...draft.data, name: initial.name || draft.data.name });
      setStep(Math.min(Math.max(draft.step, 1), SAVE_STEP));
    }
    setRestored(true);
  }, [initial.level, initial.name]);

  useEffect(() => {
    if (restored && step <= SAVE_STEP) saveDraft({ step, data });
  }, [restored, step, data]);

  const available = useMemo(
    () =>
      subjectsForClass(subjects, data.level, data.classLevel).filter(
        (subject) => data.level !== "undergraduate" || !data.programmeId || subject.programmes.includes(data.programmeId),
      ),
    [subjects, data.level, data.classLevel, data.programmeId],
  );
  const availableIds = useMemo(() => new Set(available.map((subject) => subject.id)), [available]);
  const chosen = data.selectedSubjects.filter((id) => availableIds.has(id));
  const totalUnits = chosen.reduce((sum, id) => sum + (subjects.find((s) => s.id === id)?.creditUnits ?? 0), 0);

  const patch = (change: Partial<WizardData>) => {
    setError(null);
    setData((current) => ({ ...current, ...change }));
  };

  function changeLevel(level: EducationLevel) {
    if (level === data.level) return;
    const fresh = defaultWizardData(level, data.name, programmes[0]?.slug ?? "");
    setError(null);
    setData({ ...fresh, name: data.name });
  }

  function go(next: number) {
    setStep(next);
    setError(null);
    setAnnounce(`Step ${next} of ${LAST_STEP}, ${STEP_TITLES[next - 1]}`);
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  function save(after: () => void) {
    const programme = programmes.find((p) => p.slug === data.programmeId);
    startTransition(async () => {
      const result = await saveOnboarding({
        preferredName: data.name,
        ageBand: data.ageBand,
        educationLevel: data.level,
        classLevel: data.classLevel,
        institution: data.institution || undefined,
        programme: programme?.name,
        programmeId: data.level === "undergraduate" ? data.programmeId || undefined : undefined,
        currentSemester: data.level === "undergraduate" ? data.semester : undefined,
        examTargets: data.examTargets.length > 0 ? data.examTargets : ["none"],
        selectedSubjectIds: chosen,
        goal: data.goal,
      });
      if (!result.ok) {
        setError("We could not save that. Check your name and courses, then try again.");
        return;
      }
      after();
    });
  }

  function next() {
    const problem = stepError(step, data, availableIds);
    if (problem) return setError(problem);
    // One subject to choose from is no choice: it is ticked already, and can still be unticked.
    if (step === 2 && isIgcse(data) && available.length === 1 && chosen.length === 0) patch({ selectedSubjects: [available[0].id] });
    // The profile is saved once the goal is chosen; the tutor key step after it needs a profile to attach the key to.
    if (step === SAVE_STEP) return save(() => go(step + 1));
    if (step === LAST_STEP) {
      clearDraft();
      // A joining link is not a page: it clears the kept code and leads on, so the browser goes to it itself.
      if (startAt !== "/home") return window.location.assign(startAt);
      router.push("/home");
      router.refresh();
      return;
    }
    go(step + 1);
  }

  const optional = step === 5;
  const continueLabel = step === LAST_STEP ? "Start learning" : step === SAVE_STEP ? (pending ? "Saving…" : "Save and continue") : optional ? "Skip for now" : "Continue";

  return (
    <div className="wizard">
      <header className="wizard__head">
        <span className="logo__wordmark">Mindspark</span>
        <ol className="stepper" aria-label="Progress">
          {STEP_TITLES.map((title, index) => (
            <li
              key={title}
              className={index + 1 < step ? "stepper__dot is-done" : index + 1 === step ? "stepper__dot is-current" : "stepper__dot"}
              aria-current={index + 1 === step ? "step" : undefined}
              title={title}
            />
          ))}
        </ol>
        {step < LAST_STEP ? (
          <LeaveForm action={logOut} owner={deviceOwner}>
            <button type="submit" className="btn btn--ghost btn--sm" onClick={() => saveDraft({ step, data })}>
              Save and finish later
            </button>
          </LeaveForm>
        ) : (
          <span />
        )}
      </header>

      <main className="wizard__body">
        <div className="wizard__inner" key={step}>
          <p className="eyebrow">
            Step {step} of {LAST_STEP}
          </p>
          <h1 ref={headingRef} tabIndex={-1} className="wizard__title">
            {STEP_TITLES[step - 1]}
          </h1>
          <p className="wizard__blurb">{STEP_BLURBS[step - 1]}</p>

          {step === 1 && initial.signedIn && <ImportEntry onImported={clearDraft} startAt={startAt} />}
          {step === 1 && <LevelStep data={data} patch={patch} askName={initial.isGuest || !initial.name} onLevel={changeLevel} igcseReady={igcseReady} />}
          {step === 2 && <StudiesStep data={data} patch={patch} programmes={programmes} />}
          {step === 3 && (
            <CoursesStep
              available={available}
              selected={data.selectedSubjects}
              onChange={(ids) => patch({ selectedSubjects: ids })}
              undergraduate={data.level === "undergraduate"}
              classLevel={data.classLevel}
            />
          )}
          {step === 4 && <GoalStep data={data} patch={patch} />}
          {step === 5 && <TutorStep />}
          {step === 6 && <WizardDone data={data} programmes={programmes} subjects={subjects} chosen={chosen} totalUnits={totalUnits} />}

          {error && (
            <p className="banner banner--error wizard__error" role="alert">
              {error}
            </p>
          )}
        </div>
      </main>

      <footer className="wizard__foot">
        {step > 1 && step < LAST_STEP ? (
          <button type="button" className="btn btn--secondary" onClick={() => go(step - 1)} disabled={pending}>
            <ArrowLeft size={18} aria-hidden /> Back
          </button>
        ) : (
          <span />
        )}
        <span className="wizard__total" aria-live="polite">
          {step === 3 && (
            <>
              <CheckCircle size={18} weight="fill" aria-hidden /> {chosen.length} {data.level === "undergraduate" ? "course" : "subject"}
              {chosen.length === 1 ? "" : "s"}
              {data.level === "undergraduate" && ` · ${totalUnits} unit${totalUnits === 1 ? "" : "s"}`}
            </>
          )}
        </span>
        <button type="button" className="btn btn--primary" onClick={next} disabled={pending}>
          {continueLabel} {step < LAST_STEP && <ArrowRight size={18} aria-hidden />}
        </button>
        <span className="visually-hidden" role="status" aria-live="polite">
          {announce}
        </span>
      </footer>
    </div>
  );
}
