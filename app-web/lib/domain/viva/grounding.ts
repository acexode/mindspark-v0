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
  const q = squash(quote).replace(/^["']+|["'.]+$/g, "").trim();
  if (q.length < 8) return false;
  if (squash(source).includes(q)) return true;
  return isGrounded(quote, source);
}

/** The citation as checked against this session's sections and turns, or null when it does not hold. */
export function checkCitation(cite: Citation, sections: readonly VivaSection[], turns: readonly VivaTurn[] = []): Citation | null {
  if (cite.from === "heading") return sections.some((s) => s.id === cite.sectionId) ? cite : null;
  if (cite.from === "section") {
    const section = sections.find((s) => s.id === cite.sectionId);
    if (!section || !section.askable) return null;
    return isQuoted(cite.quote, section.text) ? { ...cite, quote: cite.quote.trim().replace(/^["“]|["”]$/g, "") } : null;
  }
  const turn = turns.find((t) => t.id === cite.turnId);
  if (!turn?.answer) return null;
  return isQuoted(cite.quote, turn.answer) ? { ...cite, quote: cite.quote.trim().replace(/^["“]|["”]$/g, "") } : null;
}

/** Normalised question text, to drop near-duplicates the model wrote twice. */
export function questionKey(text: string): string {
  return squash(text)
    .split(" ")
    .filter((w) => w.length > 3)
    .slice(0, 12)
    .join(" ");
}
