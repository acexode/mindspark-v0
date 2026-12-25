import type { PublicPaperQuestion } from "@/lib/content/paper-question-schema";
import { boxesOf, boxKey } from "@/lib/domain/igcse/boxes";
import { readBox } from "@/lib/domain/igcse/typed";

export interface PaperCheck {
  /** Questions with something typed. */
  started: Set<string>;
  /** Places in the paper of questions with an empty box. Parts done by hand have none. */
  blank: number[];
  /** Answers that could not be read, by place and part. */
  unread: Array<{ index: number; label: string }>;
}

/** What to say before a paper is handed in. The screen's reading is the marker's reading. */
export function checkAnswers(questions: readonly PublicPaperQuestion[], answers: Readonly<Record<string, string>>): PaperCheck {
  const check: PaperCheck = { started: new Set(), blank: [], unread: [] };
  questions.forEach((q, index) => {
    let empty = false;
    for (const { label, answer } of q.parts) {
      const typed = Array.from({ length: boxesOf(answer) }, (_, i) => answers[boxKey(q.id, label, i)] ?? "");
      if (typed.some((text) => text.trim() !== "")) check.started.add(q.id);
      if (typed.some((text) => text.trim() === "")) empty = true;
      if (typed.some((text) => readBox(answer, text)?.ok === false)) check.unread.push({ index, label });
    }
    if (empty) check.blank.push(index);
  });
  return check;
}
