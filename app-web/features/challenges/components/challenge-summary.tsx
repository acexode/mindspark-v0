"use client";

import Link from "next/link";
import type { Route } from "next";
import { ArrowCounterClockwise, ArrowRight, CheckCircle, Circle } from "@phosphor-icons/react";
import type { ChallengeFinish } from "../server/challenge-actions";

interface Props {
  finish: ChallengeFinish;
  onAgain: () => void;
}

/** The finished challenge: the mark, the XP and how it was earned, and the concepts used, each linked to its lesson. */
export function ChallengeSummary({ finish, onAgain }: Props) {
  const { xp } = finish;
  const strong = finish.percent >= 70;
  const rows = [
    { label: "Accuracy", detail: `${fmt(finish.earned)} of ${finish.outOf} marks`, value: xp.accuracy },
    { label: "No hints", detail: finish.hints === 0 ? "solved without one" : `${finish.hints} ${finish.hints === 1 ? "hint" : "hints"} used`, value: xp.noHints },
    { label: "Explanation", detail: finish.explanation === null ? "not written" : `${finish.explanation}% of the key points`, value: xp.explanation },
  ];
  return (
    <section className="chl-summary" aria-labelledby="chl-summary-title">
      <div className="chl-summary__score" data-strong={strong || undefined}>
        <svg viewBox="0 0 120 120" className="chl-ring" aria-hidden>
          <circle cx="60" cy="60" r="52" className="chl-ring__track" />
          <circle cx="60" cy="60" r="52" className="chl-ring__fill" pathLength={100} strokeDasharray={`${finish.percent} 100`} />
        </svg>
        <p className="chl-summary__pct num">
          {finish.percent}
          <small>%</small>
        </p>
        <p className="chl-summary__marks num">
          {fmt(finish.earned)} of {finish.outOf} marks
        </p>
      </div>

      <div className="chl-summary__body">
        <h2 id="chl-summary-title" tabIndex={-1}>{strong ? "Challenge complete. Well worked." : finish.percent >= 40 ? "Challenge complete. A solid start." : "Challenge complete. Worth another look."}</h2>
        <p className="chl-summary__lead">
          {finish.countedForMastery
            ? "Each concept below now carries this challenge as evidence in your progress."
            : "Your first run already counts for your progress; this one updates your best."}
        </p>

        <div className="chl-xp chl-xpbox">
          <table className="chl-xptable">
            <caption className="sr-only">How this run earned XP</caption>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label}>
                  <th scope="row">
                    {r.label} <small>{r.detail}</small>
                  </th>
                  <td className="num">+{r.value}</td>
                </tr>
              ))}
              {xp.hintCost > 0 && (
                <tr>
                  <th scope="row">
                    Hints <small>4 XP each</small>
                  </th>
                  <td className="num">−{xp.hintCost}</td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">This run</th>
                <td className="num">
                  <span>{xp.total} XP</span>
                </td>
              </tr>
            </tfoot>
          </table>
          <p className="chl-xpbox__note">
            {xp.awarded > 0
              ? xp.awarded === xp.total
                ? `${xp.awarded} XP added.`
                : `${xp.awarded} XP added: the improvement on your best run.`
              : "No new XP: your best run on this challenge was worth as much. XP only counts improvement."}
          </p>
        </div>

        <h3 className="chl-summary__sub">Concepts you used</h3>
        <ul className="chl-concepts">
          {finish.concepts.map((c) => (
            <li key={c.id}>
              <Link href={c.href as Route} className="chl-concept" style={{ ["--dot" as string]: c.accent }}>
                {c.correct ? <CheckCircle size={18} weight="fill" className="chl-concept__ok" aria-label="Shown well" /> : <Circle size={18} aria-label="Worth revisiting" />}
                <span className="chl-concept__text">
                  <span className="chl-concept__name">{c.name}</span>
                  <span className="chl-concept__subject">{c.subjectName}</span>
                </span>
                <span className="chl-concept__go">
                  {c.correct ? "Lesson" : "Revisit"} <ArrowRight size={14} aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <div className="chl-stage__actions">
          <Link className="btn btn--primary" href="/challenges">
            More challenges <ArrowRight size={18} aria-hidden />
          </Link>
          <button type="button" className="btn btn--ghost" onClick={onAgain}>
            <ArrowCounterClockwise size={18} aria-hidden /> Do it again
          </button>
        </div>
      </div>
    </section>
  );
}

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
