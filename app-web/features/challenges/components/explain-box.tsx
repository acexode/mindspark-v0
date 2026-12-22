"use client";

import { useState, useTransition } from "react";
import { CheckCircle, Circle, FlagCheckered, MinusCircle } from "@phosphor-icons/react";
import { LimitNotice } from "@/components/ui/limit-notice";
import { MathText } from "@/components/ui/math-text";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import type { ExplanationView } from "@/lib/server/challenges/view";
import { explainChallenge } from "../server/challenge-actions";

interface Props {
  challengeId: string;
  prompt: string;
  points: number;
  initial: ExplanationView | null;
  pending: boolean;
  onFinish: () => void;
}

const MIN_WORDS = 12;

/**
 * The optional closing box: the student explains how they tackled the challenge and sees which key points they
 * covered, as in Teach Me Back. Then they finish, with or without it.
 */
export function ExplainBox({ challengeId, prompt, points, initial, pending, onFinish }: Props) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<ExplanationView | null>(initial);
  const [limited, setLimited] = useState<LimitKind | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, start] = useTransition();
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  const check = () =>
    start(async () => {
      const outcome = await explainChallenge(challengeId, text);
      if (!outcome.ok) return setError(outcome.message);
      setError(null);
      setResult(outcome.explanation);
      setLimited(outcome.limited);
    });

  return (
    <section className="chl-explain" aria-labelledby="chl-explain-title">
      <header className="chl-explain__head">
        <span className="chl-explain__eyebrow">Optional</span>
        <h3 id="chl-explain-title">Explain your approach</h3>
        <p>
          <MathText text={prompt} /> We look for {points} key points. <span className="chl-xp">Up to 10 XP more.</span>
        </p>
      </header>

      {result && (
        <div className="chl-explain__result">
          <p className="chl-explain__score">
            <span className="num">{result.coverage}%</span> of the key points
            <span className="chl-explain__mode">{result.mode === "ai" ? "AI feedback" : "Quick check"}</span>
          </p>
          <ul className="chl-marked">
            {result.points.map((p) => (
              <li key={p.id} data-right={p.status === "covered" || undefined} data-part={p.status === "partly" || undefined}>
                {p.status === "covered" ? <CheckCircle size={18} weight="fill" aria-label="Covered" /> : p.status === "partly" ? <MinusCircle size={18} weight="fill" aria-label="Partly covered" /> : <Circle size={18} aria-label="Not covered yet" />}
                <span>
                  <MathText text={p.text} />
                  {p.evidence && <small> “{p.evidence}”</small>}
                </span>
              </li>
            ))}
          </ul>
          {result.incorrect.map((wrong) => (
            <p key={wrong.text} className="chl-explain__wrong">
              <strong>Check this:</strong> “{wrong.text}” <MathText text={wrong.correction} />
            </p>
          ))}
          {limited && <LimitNotice kind={limited} surface="challenge" />}
        </div>
      )}

      <div className="field">
        <label className="field__label" htmlFor="chl-explain-text">
          {result ? "Have another go, if you like. Your better try counts." : "Your explanation"}
        </label>
        <textarea id="chl-explain-text" className="input chl-short" rows={6} maxLength={6000} value={text} onChange={(e) => setText(e.target.value)} placeholder="First I worked out… then… because…" />
        <span className="field__hint num">{words < MIN_WORDS ? `${words} words. Write at least ${MIN_WORDS}.` : `${words} words`}</span>
      </div>

      <div className="chl-stage__actions">
        <button type="button" className="btn btn--secondary" onClick={check} disabled={checking || pending || words < MIN_WORDS}>
          {checking ? "Reading it…" : "Check my explanation"}
        </button>
        <button type="button" className="btn btn--primary" onClick={onFinish} disabled={checking || pending}>
          <FlagCheckered size={18} aria-hidden /> {pending ? "Finishing…" : result ? "Finish the challenge" : "Finish without explaining"}
        </button>
      </div>
      {error && (
        <p className="banner banner--warning" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
