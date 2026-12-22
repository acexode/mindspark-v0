import katex from "katex";

/** Why a piece of LaTeX does not render in KaTeX, or null when it does. */
export function latexError(latex: string): string | null {
  try {
    katex.renderToString(latex, { throwOnError: true });
    return null;
  } catch (error) {
    return `${latex} (${(error as Error).message.split("\n")[0]})`;
  }
}

/**
 * Problems with prose that may hold maths in `$…$`: unbalanced markers, maths that does not render, and LaTeX
 * commands left outside the markers (they would show as raw backslashes).
 */
export function proseLatexIssues(where: string, text: string): string[] {
  const parts = text.split("$");
  if (parts.length % 2 === 0) return [`${where}: unbalanced $ (every piece of maths needs an opening and a closing $)`];
  const issues: string[] = [];
  parts.forEach((part, i) => {
    if (i % 2 === 1) {
      const error = latexError(part);
      if (error) issues.push(`${where}: maths does not render: ${error}`);
    } else if (/\\[a-zA-Z{}]/.test(part)) issues.push(`${where}: LaTeX outside maths markers; wrap it in $…$ so it renders`);
  });
  return issues;
}
