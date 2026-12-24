import katex from "katex";
import { latexToSpeech } from "@/lib/domain/read-aloud/latex";

/**
 * Renders text containing inline `$…$` maths and simple markdown emphasis.
 * Every subject can use this safely — text without `$` passes straight through.
 */
export function MathText({ text }: { text: string }) {
  return <span dangerouslySetInnerHTML={{ __html: renderMathText(text) }} />;
}

/**
 * Emphasis is applied to the whole text with each formula held as a placeholder, so bold or italics may wrap maths
 * ("**Solve for $x$**"). Each formula keeps `data-tex` (the lesson selection menu reads it). Line breaks next to a
 * displayed formula are dropped: the formula is already on its own line, so they would only add empty gaps.
 * Each also carries its words for screen readers ("x squared plus 1"), because KaTeX hides what it draws from them.
 * A fenced code block (```python … ```) is held back in the same way, first, so nothing inside it is read as maths or
 * emphasis and its line breaks and indentation stay as written.
 */
export function renderMathText(text: string): string {
  const blocks: string[] = [];
  const parts = splitMath(holdCodeBlocks(text, blocks));
  const formulas: string[] = [];
  let joined = "";
  parts.forEach((part, i) => {
    if (part.type === "math") {
      const cls = part.display ? ` class="math-block"` : "";
      formulas.push(`<span${cls} data-tex="${escapeHtml(part.value)}">${renderFormula(part.value, part.display)}</span>`);
      joined += `\u0000${formulas.length - 1}\u0000`;
      return;
    }
    let value = part.value;
    if (isDisplay(parts[i - 1])) value = value.replace(/^[ \t]*\n+/, "");
    if (isDisplay(parts[i + 1])) value = value.replace(/\n+[ \t]*$/, "");
    joined += escapeHtml(value.replace(/\u0000/g, ""));
  });
  return renderEmphasis(joined)
    .replace(/\u0000(\d+)\u0000/g, (_, n: string) => formulas[Number(n)] ?? "")
    .replace(/\u0001(\d+)\u0001/g, (_, n: string) => blocks[Number(n)] ?? "");
}

const FENCE = /\n*```[a-zA-Z+#]*[ \t]*\n([\s\S]*?)\n?[ \t]*```[ \t]*\n*/g;

/** Spans, not <pre>: this text often sits inside a paragraph, a button or a label. */
function holdCodeBlocks(text: string, blocks: string[]): string {
  return text.replace(/\u0001/g, "").replace(FENCE, (_, code: string) => {
    blocks.push(`<span class="code-block"><code>${escapeHtml(code)}</code></span>`);
    return `\u0001${blocks.length - 1}\u0001`;
  });
}

function isDisplay(part: Part | undefined): boolean {
  return part?.type === "math" && part.display;
}

export function MathBlock({ latex }: { latex: string }) {
  return <div className="math-block" data-tex={latex} dangerouslySetInnerHTML={{ __html: renderFormula(latex, true) }} />;
}

/** The drawn formula with its words beside it. A formula KaTeX cannot draw is shown as its source, which is read as it is. */
function renderFormula(latex: string, display: boolean): string {
  const drawn = renderLatex(latex, display);
  if (!drawn.startsWith("<span class=\"katex") || drawn.includes("katex-error")) return drawn;
  return `<span class="${display ? "sr-only" : "spoken"}"> ${escapeHtml(latexToSpeech(latex))} </span>${drawn}`;
}

function renderLatex(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex, { displayMode, throwOnError: false, output: "html" });
  } catch {
    return escapeHtml(latex);
  }
}

type Part = { type: "text"; value: string } | { type: "math"; value: string; display: boolean };

/**
 * A `$` just before a digit, or after a space when the first `$` had a digit, is money and ends no formula: "from $60 to $90 a barrel" has no maths in it.
 * Finds `$$…$$`, `\[…\]` (display) and `\(…\)`, `$…$` (inline). Models often write the backslash
 * forms, so all four are accepted. An unclosed delimiter (a reply still streaming) stays plain text.
 */
const MATH_PATTERN = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?!\d[^$]*\s\$)((?:\\\$|[^$])+)\$(?!\d)/g;

function splitMath(text: string): Part[] {
  const parts: Part[] = [];
  const pattern = new RegExp(MATH_PATTERN.source, "g");
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: "text", value: text.slice(lastIndex, match.index) });
    }
    const display = match[1] !== undefined || match[2] !== undefined;
    parts.push({ type: "math", value: (match[1] ?? match[2] ?? match[3] ?? match[4]).trim(), display });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) parts.push({ type: "text", value: text.slice(lastIndex) });
  return parts;
}

/** Emphasis on already escaped text. */
function renderEmphasis(html: string): string {
  return html
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\n/g, "<br />");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
