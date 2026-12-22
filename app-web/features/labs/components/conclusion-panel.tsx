"use client";

import { useState, useTransition } from "react";
import { CheckCircle, Sparkle, XCircle } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { MarkingGuide } from "@/features/ssce/components/marking-guide";
import type { PublicLab } from "@/lib/content/lab-schema";
import type { AiMarking } from "@/lib/domain/ssce/ai-marking";
import { finishLabAttempt, revealLabKey, suggestLabMarks, type ConclusionKey, type LabFinish } from "../server/lab-actions";

interface Props {
  labId: string;
  questions: PublicLab["conclusion"];
  aiAvailable: boolean;
  onFinished: (finish: LabFinish) => void;
}

/** Conclusion questions: answer all, then open the guide and mark written answers point by point, as WAEC theory is marked. */
export function ConclusionPanel({ labId, questions, aiAvailable, onFinished }: Props) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [key, setKey] = useState<ConclusionKey | null>(null);
  const [awarded, setAwarded] = useState<Record<string, Set<number>>>({});
  const [ai, setAi] = useState<Record<string, AiMarking>>({});
  const [aiPending, setAiPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const locked = key !== null;

  const reveal = () =>
    start(async () => {
      const result = await revealLabKey(labId, answers);
      if (!result.ok) return setError(result.message);
      setError(null);
      setKey(result.key);
    });

  const suggest = (id: string) => {
    setAiPending(id);
    void suggestLabMarks(labId, id, answers[id] ?? "").then((result) => {
      setAiPending(null);
      if (!result.ok) return setError(result.message);
      setAi((a) => ({ ...a, [id]: result.marking }));
      setAwarded((w) => ({ ...w, [id]: new Set(result.marking.points.filter((p) => p.met).map((p) => p.index)) }));
    });
  };

  const finish = () =>
    start(async () => {
      const payload = Object.fromEntries(questions.map((q) => [q.id, { answer: answers[q.id] ?? "", awarded: [...(awarded[q.id] ?? [])] }]));
      const result = await finishLabAttempt(labId, payload, Object.keys(ai).length > 0 ? "ai" : "self");
      if (!result.ok) return setError(result.message);
      onFinished(result.finish);
    });

  return (
    <div className="lab-conclusion">
      <ol className="lab-questions">
        {questions.map((q, i) => (
          <li key={q.id} className="lab-question">
            <p className="lab-question__prompt">
              <span className="lab-question__num">{i + 1}</span>
              <span><MathText text={q.prompt} /></span>
              {q.kind === "short" && <span className="lab-question__marks">{q.points} marks</span>}
            </p>
            {q.kind === "mcq" ? (
              <fieldset className="lab-options" disabled={locked}>
                <legend className="sr-only">Choose one answer</legend>
                {q.options.map((o) => {
                  const right = key?.choice[q.id]?.correctOptionId === o.id;
                  const chosen = answers[q.id] === o.id;
                  return (
                    <label key={o.id} className="lab-option" data-chosen={chosen || undefined} data-right={(locked && right) || undefined} data-wrong={(locked && chosen && !right) || undefined}>
                      <input type="radio" name={`q-${q.id}`} value={o.id} checked={chosen} onChange={() => setAnswers((a) => ({ ...a, [q.id]: o.id }))} />
                      <span className="lab-option__letter" aria-hidden>{o.id.toUpperCase()}</span>
                      <span><MathText text={o.text} /></span>
                    </label>
                  );
                })}
                {key?.choice[q.id] && (
                  <p className={`lab-verdict ${answers[q.id] === key.choice[q.id].correctOptionId ? "is-ok" : "is-missed"}`}>
                    {answers[q.id] === key.choice[q.id].correctOptionId ? <CheckCircle size={18} weight="fill" aria-hidden /> : <XCircle size={18} weight="fill" aria-hidden />}
                    <span><MathText text={key.choice[q.id].explanation} /></span>
                  </p>
                )}
              </fieldset>
            ) : (
              <>
                <textarea
                  className="input lab-answer"
                  rows={4}
                  value={answers[q.id] ?? ""}
                  readOnly={locked}
                  aria-label={`Your answer to question ${i + 1}`}
                  onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                />
                {key?.written[q.id] && (
                  <div className="lab-marking">
                    <div className="lab-marking__head">
                      <span>Tick each point your answer makes. One mark each.</span>
                      {aiAvailable && (
                        <button type="button" className="btn btn--ghost btn--sm" disabled={aiPending !== null} onClick={() => suggest(q.id)}>
                          <Sparkle size={16} weight="fill" aria-hidden /> {aiPending === q.id ? "Marking…" : "Suggest marks"}
                        </button>
                      )}
                    </div>
                    {ai[q.id] && <p className="lab-marking__ai">The ticks below are the online marker&apos;s suggestion. Change any you disagree with.</p>}
                    <MarkingGuide
                      guide={key.written[q.id].guide}
                      awarded={awarded[q.id] ?? new Set()}
                      ai={ai[q.id] ?? null}
                      locked={pending}
                      onToggle={(index) =>
                        setAwarded((w) => {
                          const next = new Set(w[q.id] ?? []);
                          if (next.has(index)) next.delete(index);
                          else next.add(index);
                          return { ...w, [q.id]: next };
                        })
                      }
                    />
                    <details className="lab-model">
                      <summary>A model answer</summary>
                      <p><MathText text={key.written[q.id].modelAnswer} /></p>
                    </details>
                  </div>
                )}
              </>
            )}
          </li>
        ))}
      </ol>

      {error && <p className="banner banner--warning" role="alert">{error}</p>}
      <div className="lab-conclusion__actions">
        {!locked ? (
          <button type="button" className="btn btn--primary" onClick={reveal} disabled={pending}>
            {pending ? "Opening…" : "Show the marking guide"}
          </button>
        ) : (
          <button type="button" className="btn btn--primary" onClick={finish} disabled={pending}>
            {pending ? "Saving…" : "Finish and save the experiment"}
          </button>
        )}
        <span className="lab-table__note">{locked ? "Your marks are worked out on the server from the points you tick." : "Answer every question first. The guide opens once you have."}</span>
      </div>
    </div>
  );
}
