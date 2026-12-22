"use client";

import Link from "next/link";
import type { Route } from "next";
import { ArrowCounterClockwise, Printer, Sparkle, Wrench } from "@phosphor-icons/react";
import { criteriaAverages, RUBRIC, strongestAndWeakest } from "@/lib/domain/viva/report";
import type { SessionView } from "@/lib/domain/viva/view";
import { ReportAnswers } from "./report-answers";
import { HighlightCard } from "./highlight-card";
import type { PanelPerson } from "./types";

/**
 * The panel's feedback. Scores and comments are the model's and say so; which answer was strongest and weakest,
 * the averages and the timing are worked out by code. Prints on plain paper.
 */
export function ReportView({ view, panel }: { view: SessionView; panel: PanelPerson[] }) {
  const report = view.report;
  if (!report) return null;
  const averages = criteriaAverages(report.answers);
  const { strongest, weakest } = strongestAndWeakest(report.answers);
  const sectionTitle = (id?: string) => view.sections.find((s) => s.id === id)?.title;
  const answeredCount = view.turns.filter((t) => t.answer && !t.passed).length;
  const passed = view.turns.filter((t) => t.passed).length;
  const minutes = Math.max(1, Math.round(view.turns.reduce((n, t) => n + (t.seconds ?? 0), 0) / 60));

  return (
    <article className="viva-report" aria-labelledby="viva-report-title">
      <header className="viva-report__head">
        <div className="viva-report__intro">
          <span className="viva-report__eyebrow">Panel feedback · {view.kindTitle}</span>
          <h1 id="viva-report-title">{view.title}</h1>
          <p className="viva-report__overall">{report.overall}</p>
          <p className="viva-ai-label">
            <Sparkle size={14} weight="fill" aria-hidden /> AI feedback{report.source === "local" ? " from the model on this laptop" : ""}. A guide to practise with, not a mark.
          </p>
        </div>
        {averages && (
          <dl className="viva-criteria" aria-label="Average score for each part of the rubric, out of 4">
            {RUBRIC.map(({ key, label, hint }) => (
              <div key={key} className="viva-criteria__row" title={hint}>
                <dt>{label}</dt>
                <dd>
                  <span className="viva-criteria__track" aria-hidden>
                    <span style={{ transform: `scaleX(${averages[key] / 4})` }} />
                  </span>
                  <span className="viva-criteria__num">{averages[key].toFixed(1)}</span>
                </dd>
              </div>
            ))}
          </dl>
        )}
        <ul className="viva-report__facts">
          <li>
            <strong>{answeredCount}</strong> answered
          </li>
          {passed > 0 && (
            <li>
              <strong>{passed}</strong> passed
            </li>
          )}
          <li>
            <strong>{minutes}</strong> min answering
          </li>
        </ul>
      </header>

      {(strongest || weakest) && (
        <div className="viva-highlights">
          {strongest && <HighlightCard tone="strong" label="Your strongest answer" view={view} panel={panel} turnId={strongest} />}
          {weakest && <HighlightCard tone="weak" label="The one to work on" view={view} panel={panel} turnId={weakest} />}
        </div>
      )}

      <div className="viva-report__grid">
        <section className="viva-report__block" aria-labelledby="viva-prepare-title">
          <h2 id="viva-prepare-title" className="viva-report__h2">
            Questions to prepare for
          </h2>
          <ol className="viva-prepare">
            {report.prepare.map((p) => (
              <li key={p.question}>
                <strong>{p.question}</strong>
                <span>{p.why}</span>
                {sectionTitle(p.sectionId) && <span className="viva-chip-static">{sectionTitle(p.sectionId)}</span>}
              </li>
            ))}
          </ol>
        </section>
        <section className="viva-report__block" aria-labelledby="viva-fix-title">
          <h2 id="viva-fix-title" className="viva-report__h2">
            {report.fixesAbout === "document" ? "Three things to fix in your document" : "Three things to work on"}
          </h2>
          <ol className="viva-fixes">
            {report.fixes.map((f, i) => (
              <li key={`${i}-${f.text}`}>
                <span className="viva-fixes__n" aria-hidden>
                  {i + 1}
                </span>
                <span className="viva-fixes__body">
                  {sectionTitle(f.sectionId) && <span className="viva-chip-static">{sectionTitle(f.sectionId)}</span>}
                  {f.quote && <q className="viva-fixes__quote">{f.quote}</q>}
                  <span>{f.text}</span>
                  {f.by === "check" && (
                    <span className="viva-fixes__by">
                      <Wrench size={12} aria-hidden /> From Mindspark&apos;s check of your headings
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <ReportAnswers view={view} panel={panel} strongest={strongest} weakest={weakest} />

      <footer className="viva-report__actions viva-noprint">
        <button type="button" className="btn btn--secondary" onClick={() => window.print()}>
          <Printer size={18} aria-hidden /> Print
        </button>
        <Link className="btn btn--primary" href={`/viva/new/${view.kind}` as Route}>
          <ArrowCounterClockwise size={18} aria-hidden /> Practise again
        </Link>
        <Link className="btn btn--ghost" href={`/viva/${view.id}/questions` as Route}>
          Likely questions to print
        </Link>
      </footer>
    </article>
  );
}
