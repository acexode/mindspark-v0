import { isGrounded } from "@/lib/domain/materials/questions";
import type { Citation, VivaSection, VivaTurn } from "./types";

/**
 * Every question the panel's model writes must point at the source: a phrase from a section of the document, or
 * from one of the student's own answers for a follow-up. The phrase is checked the way Study lab checks its quotes,
 * so a question about something the document never says is dropped before the student sees it.
 */

const squash = (text: string) =>
  text
    .toLowerCase()
    .replace(/[‘’`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^a-z0-9'"%.\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * True when the quote is really in the text: copied (allowing for punctuation and case), or close enough in its
 * words, as Study lab allows (a small model paraphrases a little). Very short quotes must be exact.
 */
export function isQuoted(quote: string, source: string): boolean {
  // "…the computer decides … not a person…": every part between the ellipses must be there.
  const parts = quote.split(/\.{3}|…/).map(cleanQuote).filter((p) => p.length > 0);
  if (parts.length === 0) return false;
  const whole = squash(source);
  return parts.every((part) => {
    const q = squash(part).replace(/^["']+|["'.]+$/g, "").trim();
    if (q.length < 8) return parts.length > 1 && q.length > 0 && whole.includes(q);
    return whole.includes(q) || isGrounded(part, source);
  });
}

/** A quote as shown: no wrapping quotation marks or leading and trailing ellipses. */
export function cleanQuote(quote: string): string {
  return quote
    .trim()
    .replace(/^["“”'‘’]+|["“”'‘’]+$/g, "")
    .replace(/^(\.{3}|…)\s*|\s*(\.{3}|…)$/g, "")
    .replace(/^["“”'‘’]+|["“”'‘’]+$/g, "")
    .trim();
}

/** "S3", "[s3]" or "section s3" from a model all mean "s3". */
export function sectionIdOf(raw: string | null | undefined): string {
  const match = /s\s*(\d{1,3})/i.exec(raw ?? "");
  return match ? `s${match[1]}` : "";
}

/** The citation as checked against this session's sections and turns, or null when it does not hold. */
export function checkCitation(cite: Citation, sections: readonly VivaSection[], turns: readonly VivaTurn[] = []): Citation | null {
  if (cite.from === "heading") return sections.some((s) => s.id === cite.sectionId) ? cite : null;
  if (cite.from === "section") {
    const section = sections.find((s) => s.id === cite.sectionId);
    if (!section || !section.askable) return null;
    return isQuoted(cite.quote, section.text) ? { ...cite, quote: cleanQuote(cite.quote) } : null;
  }
  const turn = turns.find((t) => t.id === cite.turnId);
  if (!turn?.answer) return null;
  return isQuoted(cite.quote, turn.answer) ? { ...cite, quote: cleanQuote(cite.quote) } : null;
}

/** Normalised question text, to drop near-duplicates the model wrote twice. */
export function questionKey(text: string): string {
  return squash(text)
    .split(" ")
    .filter((w) => w.length > 3)
    .slice(0, 12)
    .join(" ");
}
