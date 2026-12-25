import "server-only";
import type { PaperQuestion, PaperStep } from "@/lib/content/paper-question-schema";
import { answerLine } from "@/lib/domain/igcse/answer-text";
import { tickable } from "@/lib/domain/igcse/marking";
import { partKey } from "@/lib/domain/igcse/boxes";
import type { PartMark, PartMarks } from "@/lib/domain/igcse/types";

/** A part once it is marked: only now do the answer and the working leave the server. */
export interface MarkedPart {
  key: string;
  label: string;
  mark: PartMark;
  /** Null while the answer could not be read: it is typed again first. */
  scheme: { /** Text with `$maths$` in it. */ answer: string; working: PaperStep[]; tickable: number[] } | null;
}

export function markedParts(question: PaperQuestion, marks: PartMarks): MarkedPart[] {
  return question.parts.map((part) => {
    const key = partKey(question.id, part.label);
    const mark = marks[key] ?? { verdict: "blank" as const, marks: 0 };
    return { key, label: part.label, mark, scheme: mark.verdict === "unreadable" ? null : { answer: answerLine(part.answer), working: part.working, tickable: tickable(part, mark.verdict) } };
  });
}
