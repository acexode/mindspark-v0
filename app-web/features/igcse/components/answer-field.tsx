"use client";

import { useEffect, useState } from "react";
import { MathText } from "@/components/ui/math-text";
import type { PublicPaperPart } from "@/lib/content/paper-question-schema";
import { boxesOf, boxKey } from "@/lib/domain/igcse/boxes";
import { MAX_TYPED, readBox } from "@/lib/domain/igcse/typed";
import { MathsKeys } from "./maths-keys";

interface Props {
  questionId: string;
  part: PublicPaperPart;
  answers: Readonly<Record<string, string>>;
  onChange: (box: string, text: string) => void;
  /** The box last used in this question: it keeps its row of signs. */
  active: string | null;
  onActive: (box: string) => void;
}

/** Where one part is answered: boxes with what the paper prints round them, options, or a word on doing it by hand. */
export function AnswerField(props: Props) {
  const { questionId, part, answers, onChange, active, onActive } = props;
  const { answer, label } = part;
  const named = label ? `part ${label}` : "this question";

  if (answer.kind === "written") return <p className="ig-byhand">Do this one on your paper. You mark it yourself, against the full answer, once your work is handed in.</p>;

  if (answer.kind === "choice") {
    const box = boxKey(questionId, label, 0);
    return (
      <fieldset className="ig-options">
        <legend className="sr-only">Choose the answer to {named}</legend>
        {answer.options.map((option, i) => (
          <label key={i}>
            <input type="radio" name={box} checked={answers[box] === String(i)} onChange={() => onChange(box, String(i))} />
            <span>
              <MathText text={option} />
            </span>
          </label>
        ))}
      </fieldset>
    );
  }

  const boxes = Array.from({ length: boxesOf(answer) }, (_, i) => boxKey(questionId, label, i));
  const labels = answer.kind === "numbers" ? answer.labels : undefined;
  const before = "before" in answer ? answer.before : undefined;
  const after = "after" in answer ? answer.after : undefined;
  const open = active !== null && boxes.includes(active) ? active : null;
  return (
    <div className="ig-answer">
      <div className="ig-answer__boxes" data-many={boxes.length > 1 || undefined}>
        {boxes.map((box, i) => (
          <Box
            key={box}
            box={box}
            text={answers[box] ?? ""}
            read={(text) => readBox(answer, text)}
            name={`Answer to ${named}${labels ? `, ${labels[i]}` : boxes.length > 1 ? `, box ${i + 1}` : ""}${after ? `, in ${after}` : ""}`}
            before={labels?.[i] ?? before}
            after={after}
            wide={answer.kind === "expression" || answer.kind === "inequality"}
            plain={answer.kind === "number" || answer.kind === "numbers"}
            onChange={(text) => onChange(box, text)}
            onFocus={() => onActive(box)}
          />
        ))}
      </div>
      {boxes.length > 1 && !labels && <p className="ig-answer__note">In any order.</p>}
      {open && <MathsKeys kind={answer.kind} boxId={open} onType={(text) => onChange(open, text)} />}
    </div>
  );
}

interface BoxProps {
  box: string;
  text: string;
  read: (text: string) => ReturnType<typeof readBox>;
  name: string;
  before?: string;
  after?: string;
  wide: boolean;
  plain: boolean;
  onChange: (text: string) => void;
  onFocus: () => void;
}

/** One box, with what we read in it underneath: exactly what will be marked. */
function Box({ box, text, read, name, before, after, wide, plain, onChange, onFocus }: BoxProps) {
  const reading = read(text);
  // Half-typed maths is not a mistake, so the hint waits for a pause. It never appears on leaving the box: that would move
  // the page under a click on the button below, and the click would be lost.
  const [paused, setPaused] = useState(true);
  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => setPaused(true), 1400);
    return () => window.clearTimeout(timer);
  }, [text, paused]);
  const unread = reading?.ok === false && paused;
  return (
    <div className="ig-box" data-wide={wide || undefined}>
      <div className="ig-box__line">
        {before && (
          <span className="ig-box__around" aria-hidden="true">
            <MathText text={before} />
          </span>
        )}
        <input
          id={box}
          type="text"
          inputMode={plain ? "decimal" : "text"}
          value={text}
          maxLength={MAX_TYPED}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-label={name}
          aria-describedby={`${box}-read`}
          data-unread={unread || undefined}
          onFocus={onFocus}
          onChange={(e) => {
            setPaused(false);
            onChange(e.target.value);
          }}
        />
        {after && (
          <span className="ig-box__around" aria-hidden="true">
            <MathText text={after} />
          </span>
        )}
      </div>
      <p id={`${box}-read`} className="ig-box__read" data-unread={unread || undefined}>
        {unread ? (
          reading.hint
        ) : reading?.ok && /[^\d.\-\s]/.test(text) ? (
          <>
            Reads as <MathText text={`$${reading.latex}$`} />
          </>
        ) : null}
      </p>
    </div>
  );
}
