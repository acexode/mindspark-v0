"use client";

import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpenText, CaretDown, ListChecks, PencilSimpleLine } from "@phosphor-icons/react";
import type { SkillLevel } from "@/lib/domain/skills/types";
import { AskTutorPanel } from "./ask-tutor-panel";
import { useTutorLevel, type TutorChip } from "./tutor-tone";
import { TutorUnitPicker, type TutorSubjectGroup, type TutorUnit } from "./tutor-unit-picker";

interface TutorWorkspaceProps {
  subjects: TutorSubjectGroup[];
  initialUnitId: string;
  /** For the "/" skills palette. */
  skillLevel: SkillLevel;
  /** A skill to start on arrival (`/tutor?skill=socrates`), e.g. from a lesson's Study tools. */
  initialSkill?: string;
}

function locate(subjects: TutorSubjectGroup[], unitId: string) {
  for (const subject of subjects) {
    for (const topic of subject.topics) {
      const unit = topic.units.find((u) => u.id === unitId);
      if (unit) return { subject, topic, unit };
    }
  }
  return null;
}

/**
 * The full-page tutor. A slim header carries the unit picker (a popover, never a permanent rail, so the conversation gets
 * the width on a 13-inch screen); the conversation column is centred with the composer pinned underneath.
 */
export function TutorWorkspace({ subjects, initialUnitId, skillLevel, initialSkill }: TutorWorkspaceProps) {
  const router = useRouter();
  const level = useTutorLevel();
  const casual = level !== "undergraduate";
  const unitNoun = casual ? "topic" : "unit";
  const [unitId, setUnitId] = useState(initialUnitId);
  const [pickerOpen, setPickerOpen] = useState(false);
  // Starts once, on the unit the student arrived on; switching units leaves it behind.
  const [startSkill, setStartSkill] = useState(initialSkill);
  const pickerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const located = useMemo(() => locate(subjects, unitId) ?? locate(subjects, initialUnitId), [subjects, unitId, initialUnitId]);

  useEffect(() => {
    if (!pickerOpen) return;
    const onPointer = (event: PointerEvent) => {
      if (!pickerRef.current?.contains(event.target as Node)) setPickerOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setPickerOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [pickerOpen]);

  if (!located) return null;
  const { subject, topic, unit } = located;

  function select(id: string) {
    setUnitId(id);
    setStartSkill(undefined);
    setPickerOpen(false);
    // The URL is the source of truth, so a refresh or shared link keeps the same unit.
    router.replace(`/tutor?subtopic=${encodeURIComponent(id)}` as Route, { scroll: false });
  }

  return (
    <div className="tutor-workspace subject" style={{ ["--s" as string]: subject.accent, ["--accent" as string]: subject.accent }}>
      <header className="tutor-head">
        <div className="tutor-head__pick" ref={pickerRef}>
          <button
            ref={triggerRef}
            type="button"
            className="tutor-pick-btn"
            aria-expanded={pickerOpen}
            aria-controls="tutor-unit-popover"
            onClick={() => setPickerOpen((open) => !open)}
          >
            <span className="tutor-pick-btn__text">
              <span className="tutor-pick-btn__subject">
                {subject.label} · {topic.name}
              </span>
              <span className="tutor-pick-btn__unit">{unit.name}</span>
            </span>
            <CaretDown size={16} aria-hidden />
          </button>
          {pickerOpen && (
            <div id="tutor-unit-popover" className="tutor-popover" role="dialog" aria-label={`Switch ${unitNoun}`}>
              <TutorUnitPicker subjects={subjects} activeUnitId={unit.id} onSelect={select} unitNoun={unitNoun} autoFocus />
            </div>
          )}
        </div>

        <div className="tutor-head__tools">
          {unit.objectives.length > 0 && (
            <details className="tutor-sources">
              <summary>
                <ListChecks size={18} aria-hidden /> Working from {unit.objectives.length}
              </summary>
              <div className="tutor-sources__panel">
                <p className="tutor-rail-title">The tutor is working from</p>
                <ul className="tutor-objectives">
                  {unit.objectives.map((objective) => (
                    <li key={objective}>{objective}</li>
                  ))}
                </ul>
              </div>
            </details>
          )}
          {unit.lessonHref && (
            <Link className="btn btn--secondary btn--sm" href={unit.lessonHref as Route}>
              <BookOpenText size={16} aria-hidden /> Lesson
            </Link>
          )}
          {unit.practiceHref && (
            <Link className="btn btn--secondary btn--sm" href={unit.practiceHref as Route}>
              <PencilSimpleLine size={16} aria-hidden /> Practise
            </Link>
          )}
        </div>
      </header>

      <section className="tutor-convo" aria-label="Conversation with the tutor">
        <AskTutorPanel
          key={unit.id}
          variant="page"
          scope={{ subjectName: subject.name, subtopicId: unit.id, surface: "lesson" }}
          renderEmpty={(ask) => <TutorStarters unit={unit} casual={casual} onAsk={ask} />}
          skills={{ level: skillLevel, open: unit.skills }}
          autoSend={startSkill ? { skill: startSkill, nonce: 1 } : undefined}
        />
      </section>
    </div>
  );
}

/** Starters come from the unit's own objectives, so the first question is specific rather than "how can I help?". */
function TutorStarters({ unit, casual, onAsk }: { unit: TutorUnit; casual: boolean; onAsk: (chip: TutorChip) => void }) {
  const starters: TutorChip[] = [
    ...unit.objectives.slice(0, 3).map((objective) => ({
      label: objective,
      prompt: `Help me understand this: ${objective}`,
      mode: "explain" as const,
    })),
    { label: casual ? "Quiz me on this" : "Test me on this unit", prompt: "Ask me one question to check I understand.", mode: "hint", quiz: true },
  ];

  return (
    <div className="tutor-starters">
      <p className="tutor-starters-title">{casual ? "What's tripping you up?" : "Where would you like to start?"}</p>
      <p className="tutor-starters-sub">
        {casual ? "Pick one to start, or type your own question below." : "Choose a learning objective, or ask your own question."}
      </p>
      <ul>
        {starters.map((starter) => (
          <li key={starter.label}>
            <button type="button" onClick={() => onAsk(starter)}>
              <span className="tutor-starter-kind">{starter.quiz ? "Practice" : "Explain"}</span>
              {starter.label}
            </button>
          </li>
        ))}
      </ul>
      <p className="tutor-starters-homework">
        {casual ? "Stuck on a homework question?" : "Working on an assignment?"}{" "}
        <Link href="/homework">Bring it to homework help</Link>, where you get hints and steps, not the answer.
      </p>
    </div>
  );
}
