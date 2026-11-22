/**
 * Study material is split into sections before it reaches a model, because the model on a student laptop can only
 * read a few pages at a time. Everything here is pure: text in, sections out.
 */

/** Largest upload accepted, in bytes. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
/** Longest text a student can paste. */
export const MAX_PASTED_CHARS = 60_000;
/** Most text kept for one material after extraction. */
export const MAX_STORED_CHARS = 120_000;
/** Most text read in one run; the rest is kept but not processed, and the student is told. */
export const MAX_PROCESSED_CHARS = 24_000;
/** Size of one section handed to the model. */
export const SECTION_CHARS = 6_000;
export const MIN_TEXT_CHARS = 80;

export const ACCEPTED_EXTENSIONS = [".txt", ".md", ".docx", ".pdf"] as const;

/** Normalises line endings and whitespace, and strips characters a model or a browser should never see. */
export function prepareText(raw: string): string {
  return raw
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export interface SectionPlan {
  sections: string[];
  /** True when the material is longer than one run reads. */
  truncated: boolean;
  usedChars: number;
  totalChars: number;
}

/** Cuts an over-long paragraph at sentence ends where possible, and anywhere as a last resort. */
function splitLong(paragraph: string, max: number): string[] {
  const parts: string[] = [];
  let rest = paragraph;
  while (rest.length > max) {
    const window = rest.slice(0, max);
    const cut = Math.max(window.lastIndexOf(". "), window.lastIndexOf("? "), window.lastIndexOf("! "), window.lastIndexOf("\n"));
    const at = cut > max * 0.5 ? cut + 1 : max;
    parts.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

/** Packs paragraphs into sections of at most `max` characters, reading no more than `limit` characters in all. */
export function planSections(text: string, max = SECTION_CHARS, limit = MAX_PROCESSED_CHARS): SectionPlan {
  const clean = prepareText(text);
  const totalChars = clean.length;
  const readable = clean.length > limit ? clean.slice(0, limit) : clean;
  const sections: string[] = [];
  let current = "";

  for (const paragraph of readable.split(/\n{2,}/).flatMap((p) => splitLong(p.trim(), max))) {
    if (!paragraph) continue;
    if (current && current.length + paragraph.length + 2 > max) {
      sections.push(current);
      current = paragraph;
    } else {
      current = current ? `${current}\n\n${paragraph}` : paragraph;
    }
  }
  if (current) sections.push(current);

  return { sections, truncated: totalChars > limit, usedChars: readable.length, totalChars };
}

/** A short title from the first line of a document, for materials the student did not name. */
export function guessTitle(text: string, fallback: string): string {
  const first = prepareText(text).split("\n")[0]?.replace(/^#+\s*/, "").trim() ?? "";
  if (first.length < 3) return fallback;
  return first.length > 70 ? `${first.slice(0, 67).trimEnd()}…` : first;
}
