"use client";

import Link from "next/link";
import type { Route } from "next";
import { useState, type ReactNode } from "react";
import { ArrowRight, Timer } from "@phosphor-icons/react";
import { subjectGlyph } from "@/lib/domain/student/subject-glyph";

export interface PracticeOption {
  slug: string;
  /** Course code for undergraduates, the subject name otherwise. */
  label: string;
  name: string;
  accent: string;
  /** One line under the name, e.g. "3 of 7 topics cleared". */
  hint: string;
  /** In the student's own list. Only these arrive with a full progress panel. */
  mine: boolean;
}

interface PracticePickerProps {
  options: PracticeOption[];
  /** Server-rendered progress panels for the student's own subjects, keyed by slug. */
  panels: Record<string, ReactNode>;
  undergraduate: boolean;
}

/**
 * Step one is always an explicit choice of subject; the panel below it shows where the student is in that subject
 * and the ways in. Subjects outside the student's list get a plain "mixed practice" door, so they stay reachable.
 */
export function PracticePicker({ options, panels, undergraduate }: PracticePickerProps) {
  const noun = undergraduate ? "course" : "subject";
  const [slug, setSlug] = useState(options[0]?.slug ?? "");
  const [showOthers, setShowOthers] = useState(false);

  const mine = options.filter((o) => o.mine);
  const others = options.filter((o) => !o.mine);
  const primary = mine.length > 0 ? mine : others;
  const hidden = mine.length > 0 ? others : [];
  const active = options.find((o) => o.slug === slug) ?? options[0];

  const card = (o: PracticeOption) => (
    <button
      key={o.slug}
      type="button"
      aria-pressed={o.slug === active.slug}
      className={o.slug === active.slug ? "subject-option subject is-on" : "subject-option subject"}
      style={{ ["--s" as string]: o.accent }}
      onClick={() => setSlug(o.slug)}
    >
      <span className="subject-glyph" aria-hidden>
        {subjectGlyph(o.label)}
      </span>
      <span className="subject-option__text">
        <strong>{undergraduate ? o.name : o.label}</strong>
        <small>{undergraduate ? `${o.label} · ${o.hint}` : o.hint}</small>
      </span>
    </button>
  );

  return (
    <div className="practice-picker">
      <section aria-labelledby="pp-subject">
        <h2 id="pp-subject" className="heading-4">
          1 · Choose a {noun}
        </h2>
        <div className="subject-options">{primary.map(card)}</div>
        {hidden.length > 0 && (
          <>
            <button type="button" className="btn btn--ghost btn--sm" aria-expanded={showOthers} onClick={() => setShowOthers((v) => !v)}>
              {showOthers ? `Hide other ${noun}s` : `Practise another ${noun} (${hidden.length})`}
            </button>
            {showOthers && <div className="subject-options">{hidden.map(card)}</div>}
          </>
        )}
      </section>

      <section aria-labelledby="pp-way" aria-live="polite">
        <h2 id="pp-way" className="heading-4">
          2 · Choose where to start
        </h2>
        {panels[active.slug] ?? (
          <article className="practice-subject subject" style={{ ["--s" as string]: active.accent }}>
            <header className="practice-subject-head">
              <h3>{active.name}</h3>
            </header>
            <p className="practice-locked">This {noun} is not in your list, so there is no progress to continue. Mixed practice draws from the whole {noun}.</p>
            <Link className="btn btn--primary practice-mixed" href={`/practice/${active.slug}` as Route}>
              Mixed practice <ArrowRight size={18} aria-hidden />
            </Link>
          </article>
        )}
      </section>

      <Link href="/quiz" className="card card--interactive practice-picker__timed">
        <span className="mode-card__icon" aria-hidden>
          <Timer size={22} />
        </span>
        <span>
          <strong>Want a timed paper instead?</strong>
          <small className="text-sm text-muted">{undergraduate ? "Assessments" : "Quizzes"} run on a clock, hide the answers until the end, and explain every question afterwards.</small>
        </span>
        <ArrowRight size={20} aria-hidden />
      </Link>
    </div>
  );
}
