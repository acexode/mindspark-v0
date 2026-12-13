"use client";

import type { ExamSection } from "./types";

interface Props {
  section: ExamSection;
  current: number;
  answers: Record<string, string>;
  flagged: ReadonlySet<string>;
  onJump: (index: number) => void;
}

/** The numbered grid for the current subject: answered, flagged and current at a glance. */
export function Palette({ section, current, answers, flagged, onJump }: Props) {
  const answered = section.questions.filter((q) => answers[q.id]).length;
  return (
    <div className="palette">
      <div className="palette__head">
        <b>{section.name}</b>
        <span className="num">
          {answered}/{section.questions.length} answered
        </span>
      </div>
      <div className="palette__grid" role="list">
        {section.questions.map((q, i) => (
          <button
            type="button"
            role="listitem"
            key={q.id}
            className="palette__cell"
            data-answered={Boolean(answers[q.id]) || undefined}
            data-flagged={flagged.has(q.id) || undefined}
            aria-current={i === current ? "step" : undefined}
            aria-label={`Question ${i + 1}${answers[q.id] ? ", answered" : ", not answered"}${flagged.has(q.id) ? ", flagged" : ""}`}
            onClick={() => onJump(i)}
          >
            {i + 1}
          </button>
        ))}
      </div>
      <ul className="palette__legend" aria-hidden="true">
        <li data-k="answered">Answered</li>
        <li data-k="flagged">Flagged</li>
        <li data-k="open">Not answered</li>
      </ul>
    </div>
  );
}
