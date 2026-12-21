import katex from "katex";
import type { ContentIndex } from "./loader";
import type { WorkedExample } from "./examples-schema";

export interface WorkedExampleIssue {
  scope: string;
  message: string;
}

/**
 * Reference and rendering checks for worked examples. The schema already checks the shape (ids, step counts,
 * predict options, correct option = its step, answer = last step); this checks what needs the whole index:
 * the subtopic exists, every misconception id is in the catalogue, and every piece of maths renders in KaTeX.
 */
export function validateWorkedExamples(index: ContentIndex): WorkedExampleIssue[] {
  const issues: WorkedExampleIssue[] = [];
  for (const [subtopicId, examples] of index.examplesBySubtopicId) {
    if (!index.subtopicById.has(subtopicId)) {
      issues.push({ scope: subtopicId, message: "Worked examples reference a subtopic that does not exist in any subject.json" });
      continue;
    }
    for (const example of examples) {
      for (const message of exampleIssues(example, (id) => index.misconceptionById.has(id))) {
        issues.push({ scope: example.id, message });
      }
    }
  }
  return issues;
}

/** Problems with one example, given a way to tell whether a misconception id exists. */
export function exampleIssues(example: WorkedExample, misconceptionExists: (id: string) => boolean): string[] {
  const messages: string[] = [];
  const latex = (where: string, text: string) => {
    const error = latexError(text);
    if (error) messages.push(`${where}: maths does not render: ${error}`);
  };
  const prose = (where: string, text: string) => {
    const parts = text.split("$");
    if (parts.length % 2 === 0) {
      messages.push(`${where}: unbalanced $ (every piece of maths needs an opening and a closing $)`);
      return;
    }
    parts.forEach((part, i) => {
      if (i % 2 === 1) latex(where, part);
      else if (/\\[a-zA-Z{}]/.test(part)) messages.push(`${where}: LaTeX outside maths markers; wrap it in $…$ so it renders`);
    });
  };

  prose("title", example.title);
  prose("problem", example.problem);
  prose("check", example.check);
  latex("answer", example.answer);
  example.steps.forEach((step, i) => {
    const where = `step ${i + 1}`;
    latex(where, step.math);
    prose(`${where} why`, step.why);
    if (!step.predict) return;
    prose(`${where} prompt`, step.predict.prompt);
    for (const option of step.predict.options) latex(`${where} option ${option.id}`, option.math);
    for (const [optionId, id] of Object.entries(step.predict.optionMisconceptions ?? {})) {
      if (!misconceptionExists(id)) messages.push(`${where} option ${optionId}: unknown misconception ${id}`);
    }
  });
  for (const id of example.misconceptionIds) {
    if (!misconceptionExists(id)) messages.push(`misconceptionIds: unknown misconception ${id}`);
  }
  return messages;
}

function latexError(latex: string): string | null {
  try {
    katex.renderToString(latex, { throwOnError: true });
    return null;
  } catch (error) {
    return `${latex} (${(error as Error).message.split("\n")[0]})`;
  }
}
