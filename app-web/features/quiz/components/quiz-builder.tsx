"use client";

import Link from "next/link";
import type { Route } from "next";
import { useMemo, useState } from "react";
import { ArrowRight, Clipboard, GraduationCap, Timer } from "@phosphor-icons/react";
import { useCurriculum } from "@/components/layout/curriculum-context";
import { subjectGlyph } from "@/lib/domain/student/subject-glyph";
import { DIFFICULTY_LABELS, QUIZ_DIFFICULTIES, quizMinutes, type QuizDifficulty } from "@/features/quiz/difficulty";

export interface QuizMode {
  /** Route segment: /quiz/[subject]/[mode]. */
  mode: "subject" | "exam";
  label: string;
  questionCount: number;
}

export interface QuizSubject {
  slug: string;
  /** Course code for undergraduates, the subject name otherwise. */
  label: string;
  name: string;
  accent: string;
  questionCount: number;
  curricula: string[];
  modes: QuizMode[];
  mine: boolean;
}

const MODE_COPY: Record<QuizMode["mode"], string> = {
  subject: "A shorter paper across the whole course. Good for checking where you stand.",
  exam: "A full-length paper, set like the real exam.",
};

/** The real IGCSE papers are written answers, so a long multiple choice quiz must not claim to be like one. */
const IGCSE_EXAM_COPY = "A longer quiz across the whole course. For written papers, go to IGCSE.";

const DIFFICULTY_COPY: Record<QuizDifficulty, string> = {
  easy: "The most thinking time per question.",
  medium: "A comfortable pace that still keeps you moving.",
  hard: "Tight, exam-pressure timing.",
};

/**
 * Three choices, then go: which course, which paper, how much time pressure. The summary line always says exactly what
 * will happen (paper, number of questions, minutes), because students choose as much by time available as by subject.
 */
export function QuizBuilder({ subjects, undergraduate }: { subjects: QuizSubject[]; undergraduate: boolean }) {
  const igcse = useCurriculum() === "igcse";
  const noun = undergraduate ? "course" : "subject";
  const [slug, setSlug] = useState(subjects[0]?.slug ?? "");
  const [modeKey, setModeKey] = useState<QuizMode["mode"]>("subject");
  const [difficulty, setDifficulty] = useState<QuizDifficulty>("medium");
  const [showAll, setShowAll] = useState(false);

  const mine = useMemo(() => subjects.filter((s) => s.mine), [subjects]);
  const others = useMemo(() => subjects.filter((s) => !s.mine), [subjects]);
  const primary = mine.length > 0 ? mine : others;
  const hidden = mine.length > 0 ? others : [];
  const subject = subjects.find((s) => s.slug === slug) ?? subjects[0];
  const mode = subject.modes.find((m) => m.mode === modeKey) ?? subject.modes[0];
  const minutes = quizMinutes(mode.questionCount, difficulty);

  const card = (s: QuizSubject) => (
    <button
      key={s.slug}
      type="button"
      aria-pressed={s.slug === subject.slug}
      className={s.slug === subject.slug ? "subject-option subject is-on" : "subject-option subject"}
      style={{ ["--s" as string]: s.accent }}
      onClick={() => setSlug(s.slug)}
    >
      <span className="subject-glyph" aria-hidden>
        {subjectGlyph(s.label)}
      </span>
      <span className="subject-option__text">
        <strong>{undergraduate ? s.name : s.label}</strong>
        <small>
          {undergraduate ? `${s.label} · ` : ""}
          {s.questionCount.toLocaleString("en-NG")} questions
        </small>
      </span>
    </button>
  );

  return (
    <div className="quiz-builder">
      <section aria-labelledby="qb-subject">
        <h2 id="qb-subject" className="heading-4">
          1 · Choose a {noun}
        </h2>
        <div className="subject-options">{primary.map(card)}</div>
        {hidden.length > 0 && (
          <>
            <button type="button" className="btn btn--ghost btn--sm quiz-builder__more" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
              {showAll ? `Hide other ${noun}s` : `Show ${hidden.length} other ${noun}${hidden.length === 1 ? "" : "s"}`}
            </button>
            {showAll && <div className="subject-options">{hidden.map(card)}</div>}
          </>
        )}
      </section>

      <section aria-labelledby="qb-mode">
        <h2 id="qb-mode" className="heading-4">
          2 · Choose a paper
        </h2>
        <div className="mode-cards" role="radiogroup" aria-label="Paper">
          {subject.modes.map((m) => (
            <button
              key={m.mode}
              type="button"
              role="radio"
              aria-checked={m.mode === mode.mode}
              className={m.mode === mode.mode ? "mode-card is-on" : "mode-card"}
              onClick={() => setModeKey(m.mode)}
            >
              <span className="mode-card__icon" aria-hidden>
                {m.mode === "exam" ? <GraduationCap size={22} /> : <Clipboard size={22} />}
              </span>
              <strong>{m.label}</strong>
              <span className="text-sm text-muted">{igcse && m.mode === "exam" ? IGCSE_EXAM_COPY : MODE_COPY[m.mode]}</span>
              <span className="text-xs text-muted">{m.questionCount} questions</span>
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="qb-pace">
        <h2 id="qb-pace" className="heading-4">
          3 · Choose a pace
        </h2>
        <div className="mode-cards three" role="radiogroup" aria-label="Pace">
          {QUIZ_DIFFICULTIES.map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={d === difficulty}
              className={d === difficulty ? "mode-card is-on" : "mode-card"}
              onClick={() => setDifficulty(d)}
            >
              <strong>{DIFFICULTY_LABELS[d]}</strong>
              <span className="text-sm text-muted">{DIFFICULTY_COPY[d]}</span>
              <span className="text-xs text-muted text-num">{quizMinutes(mode.questionCount, d)} min</span>
            </button>
          ))}
        </div>
      </section>

      <div className="card quiz-builder__summary">
        <span className="text-sm text-secondary">
          <strong>{subject.label}</strong> · {mode.label} · {DIFFICULTY_LABELS[difficulty]} · {mode.questionCount} questions ·{" "}
          <Timer size={14} aria-hidden /> {minutes} min
        </span>
        <Link className="btn btn--primary btn--lg" href={`/quiz/${subject.slug}/${mode.mode}?difficulty=${difficulty}` as Route}>
          Start <ArrowRight size={20} aria-hidden />
        </Link>
      </div>
    </div>
  );
}
