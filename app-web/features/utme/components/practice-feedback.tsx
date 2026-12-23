"use client";

import { ArrowRight, CheckCircle, XCircle } from "@phosphor-icons/react";
import { ConfidenceMeter } from "@/components/ui/confidence-chips";
import { MathText } from "@/components/ui/math-text";
import { MisconceptionNote } from "@/components/ui/misconception-note";
import { ConstructionLink } from "@/features/board/components/construction-link";
import { ExperimentLink } from "@/features/labs/components/experiment-link";
import { CONFIDENCE_LEVELS, type Confidence } from "@/lib/domain/confidence/confidence";
import type { ExamPracticeFeedback } from "@/lib/server/exams/feedback";

interface Props {
  feedback: ExamPracticeFeedback;
  /** What the student said before checking, if they were asked. */
  confidence: Confidence | null;
  /** A short line after "Not quite", e.g. when the question comes back. */
  missedNote?: string;
  last: boolean;
  onNext: () => void;
}

/** The verdict under an untimed exam-prep practice question (UTME today's set, WAEC/NECO objective sets). */
export function PracticeFeedbackPanel({ feedback, confidence, missedNote, last, onNext }: Props) {
  return (
    <div className="practice__feedback" data-correct={feedback.correct || undefined} role="status">
      <div className="practice__verdict">
        {feedback.correct ? <CheckCircle size={22} weight="fill" aria-hidden="true" /> : <XCircle size={22} weight="fill" aria-hidden="true" />}
        <b>{feedback.correct ? "Correct" : "Not quite"}</b>
        {!feedback.correct && missedNote && <span>{missedNote}</span>}
        {confidence && (
          <span className="conf-echo">
            <ConfidenceMeter level={confidence} />
            You said {CONFIDENCE_LEVELS[confidence - 1].label.toLowerCase()}
          </span>
        )}
      </div>
      {feedback.confidenceNote && <p className={`conf-note is-${feedback.confidenceNote.tone}`}>{feedback.confidenceNote.text}</p>}
      {feedback.distractorNote && (
        <p className="practice__note">
          <MathText text={feedback.distractorNote} />
        </p>
      )}
      {feedback.misconception && <MisconceptionNote note={feedback.misconception} />}
      <p>
        <MathText text={feedback.explanation} />
      </p>
      <ExperimentLink experiment={feedback.experiment} />
      <ConstructionLink construction={feedback.construction} />
      <button type="button" className="btn btn--primary" onClick={onNext} autoFocus>
        {last ? "Finish" : "Next question"} <ArrowRight size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
