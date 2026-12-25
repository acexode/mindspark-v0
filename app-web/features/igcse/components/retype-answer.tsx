"use client";

import { useState } from "react";
import type { PublicPaperPart } from "@/lib/content/paper-question-schema";
import { AnswerField } from "./answer-field";

interface Props {
  questionId: string;
  part: PublicPaperPart;
  initial: Readonly<Record<string, string>>;
  /** What is still wrong with it, or null once it is marked. */
  onRetype: (label: string, answers: Record<string, string>) => Promise<string | null>;
}

/** An answer we could not read costs nothing: the student types it again, and only then sees the working. */
export function RetypeAnswer({ questionId, part, initial, onRetype }: Props) {
  const [answers, setAnswers] = useState<Record<string, string>>({ ...initial });
  const [active, setActive] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mark = async () => {
    setBusy(true);
    const still = await onRetype(part.label, answers).catch(() => "That didn't go through. Check your connection and try again.");
    if (still !== null) {
      setProblem(still);
      setBusy(false);
    }
  };
  return (
    <div className="ig-retype">
      <p>We couldn&apos;t read this, so it hasn&apos;t lost you anything. Type the same answer again.</p>
      <AnswerField questionId={questionId} part={part} answers={answers} onChange={(box, text) => setAnswers((cur) => ({ ...cur, [box]: text }))} active={active} onActive={setActive} />
      {problem && <p className="field__error" role="alert">{problem}</p>}
      <button type="button" className="btn btn--secondary btn--sm" disabled={busy} onClick={() => void mark()}>
        {busy ? "Marking…" : "Mark this answer"}
      </button>
    </div>
  );
}
