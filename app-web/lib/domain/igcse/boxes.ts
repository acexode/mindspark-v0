import type { PublicPaperAnswer } from "@/lib/content/paper-question-schema";

/** Names for the parts of a question and their answer boxes. Kept apart so that the browser can use them without the content schemas. */
export const partKey = (questionId: string, label: string): string => `${questionId}/${label}`;
/** One answer box: answers are saved as one flat list of these. */
export const boxKey = (questionId: string, label: string, box: number): string => `${partKey(questionId, label)}/${box}`;

/** How many boxes an answer has. */
export const boxesOf = (answer: PublicPaperAnswer): number => (answer.kind === "numbers" ? answer.count : answer.kind === "written" ? 0 : 1);

/** "(b)(i)" for "b(i)", as papers print it; nothing for a question with one part. */
export const partName = (label: string): string => (label === "" ? "" : `(${label.replace("(", ")(").replace(/\)$/, "")})`);
