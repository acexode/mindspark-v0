import { latexToSpeech } from "./latex";

/**
 * Lesson text is markdown-ish prose with inline maths between `$…$` (the same source MathText renders).
 * These helpers turn it into words to speak, split it into sentences, and give the visible text of each
 * sentence so the reader can highlight it on the page.
 */

/** Same delimiters as components/ui/math-text.tsx: `$$…$$`, `\[…\]`, `\(…\)`, `$…$`. */
const MATH_PATTERN = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?!\d[^$]*\s\$)((?:\\\$|[^$])+)\$(?!\d)/g;

const UNICODE: [RegExp, string][] = [
  [/×/g, " times "], [/÷/g, " divided by "], [/[−–](?=\s*\d)/g, " minus "], [/±/g, " plus or minus "],
  [/≤/g, " is less than or equal to "], [/≥/g, " is greater than or equal to "], [/≠/g, " is not equal to "],
  [/≈/g, " is approximately "], [/→/g, " gives "], [/⇌/g, " is in equilibrium with "], [/∞/g, " infinity "],
  [/²/g, " squared"], [/³/g, " cubed"], [/√/g, " the square root of "], [/π/g, " pi "], [/°C\b/g, " degrees Celsius"],
  [/°/g, " degrees"], [/₦\s?(\d[\d,]*(?:\.\d+)?)/g, "$1 naira"], [/(\d)\s?([½⅓⅔¼¾])/g, "$1 and $2"], [/½/g, " a half"],
  [/⅓/g, " one third"], [/⅔/g, " two thirds"], [/¼/g, " a quarter"], [/¾/g, " three quarters"], [/…/g, " "],
  [/(^|[\s(])(\d+)\/(\d+)(?=$|[\s,.;:)%])/g, "$1$2 over $3"], [/∠/g, " angle "], [/△/g, " triangle "], [/∴/g, " therefore "],
];

const ABBREVIATIONS: [RegExp, string][] = [
  [/\be\.g\.,?/gi, "for example,"], [/\bi\.e\.,?/gi, "that is,"], [/\betc\./gi, "et cetera."], [/\bvs\.?(?=\s)/gi, "versus"],
];

export interface SpokenSentence {
  /** What the speech engine says. */
  speech: string;
  /** The sentence as it appears on the page, for highlighting. Absent when it contains maths (KaTeX text differs). */
  mark?: string;
}

/** Strips markdown emphasis and code ticks, the way MathText renders them (emphasis HTML, `\n` as a line break). */
export function visibleText(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\n/g, "");
}

function proseToSpeech(text: string): string {
  let out = text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*]\s+/gm, "");
  for (const [pattern, words] of ABBREVIATIONS) out = out.replace(pattern, words);
  for (const [pattern, words] of UNICODE) out = out.replace(pattern, words);
  return out;
}

/** Prose and inline maths, converted and joined. */
export function textToSpeech(text: string): string {
  let out = "";
  let last = 0;
  for (const match of text.matchAll(new RegExp(MATH_PATTERN.source, "g"))) {
    out += proseToSpeech(text.slice(last, match.index));
    out += ` ${latexToSpeech((match[1] ?? match[2] ?? match[3] ?? match[4]).trim())} `;
    last = match.index + match[0].length;
  }
  out += proseToSpeech(text.slice(last));
  return out
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .trim();
}

/**
 * Splits at sentence ends, never inside maths, a decimal ("3.5") or a common abbreviation.
 * Each sentence is a separate utterance: shorter utterances pause and resume reliably in every browser.
 */
export function splitSentences(text: string): string[] {
  // A line break (a list written inside a paragraph) always ends a sentence.
  return text.split(/\n+/).flatMap(splitLine);
}

function splitLine(text: string): string[] {
  const protectedSpans: [number, number][] = [];
  for (const match of text.matchAll(new RegExp(MATH_PATTERN.source, "g"))) {
    protectedSpans.push([match.index, match.index + match[0].length]);
  }
  const inMath = (index: number) => protectedSpans.some(([start, end]) => index >= start && index < end);

  const sentences: string[] = [];
  let start = 0;
  const boundary = /([.!?])(["')\]]?)(\s+)(?=["'(\[]?[A-Z0-9$\\])/g;
  for (const match of text.matchAll(boundary)) {
    const end = match.index + match[1].length + match[2].length;
    if (inMath(match.index)) continue;
    const before = text.slice(start, match.index + 1);
    if (/\b(?:e\.g|i\.e|etc|vs|Dr|Mr|Mrs|Prof|No|Fig)\.$/i.test(before)) continue;
    sentences.push(text.slice(start, end).trim());
    start = end + match[3].length;
  }
  sentences.push(text.slice(start).trim());
  return sentences.filter((s) => s.length > 0);
}

/** A paragraph as spoken sentences, each with its visible text when it can be found on the page. */
export function speakParagraph(text: string, prefix = ""): SpokenSentence[] {
  return splitSentences(text).map((sentence, index) => {
    const speech = textToSpeech(index === 0 && prefix ? `${prefix} ${sentence}` : sentence);
    const hasMath = new RegExp(MATH_PATTERN.source).test(sentence);
    return hasMath ? { speech } : { speech, mark: visibleText(sentence).trim() };
  });
}

/** One utterance for a short piece (a heading, a list item, a table cell); never split. */
export function speakWhole(text: string, prefix = ""): SpokenSentence {
  return { speech: textToSpeech(prefix ? `${prefix} ${text}` : text) };
}
