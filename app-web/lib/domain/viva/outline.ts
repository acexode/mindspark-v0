import { planSections, prepareText } from "@/lib/domain/materials/sections";
import type { VivaSection } from "./types";

/**
 * Splits a student's document into the sections a panel would refer to ("Chapter Three: Methodology",
 * "2.3 Sampling technique"), so every question can point at one. Nigerian project reports, proposals and SIWES
 * reports mostly follow the same headings, so a few patterns go a long way; a document with no recognisable
 * headings is cut into numbered parts instead. Pure: text in, sections out.
 */

/** Most characters kept per section, and in all. A long report keeps the start of every chapter. */
export const SECTION_KEEP_CHARS = 4_000;
export const OUTLINE_KEEP_CHARS = 60_000;
export const MAX_SECTIONS = 40;
/** A section shorter than this is folded into the next one (a bare "CHAPTER ONE" line, say). */
const MIN_SECTION_CHARS = 60;

const NUMBER_WORDS = "one|two|three|four|five|six|seven|eight|nine|ten";
const CHAPTER = new RegExp(`^(chapter|section|part)\\s+(\\d{1,2}|[ivx]{1,4}|${NUMBER_WORDS})\\b[\\s:.\\-–]*(.*)$`, "i");
const NUMBERED = /^(\d{1,2}(?:\.\d{1,2}){0,3})\.?\s+([A-Za-z(].{2,})$/;
const MARKDOWN = /^#{1,4}\s+(.+)$/;

/** Headings that stand alone in reports, proposals, CVs and project write-ups. */
const KNOWN = new Set(
  [
    "abstract", "summary", "executive summary", "introduction", "background", "background of the study", "background to the study",
    "statement of the problem", "problem statement", "aim", "aims", "objectives", "aims and objectives", "aim and objectives",
    "objectives of the study", "research questions", "hypothesis", "hypotheses", "scope", "scope of the study", "significance of the study",
    "justification", "limitations", "limitations of the study", "definition of terms", "literature review", "review of related literature",
    "theoretical framework", "conceptual framework", "methodology", "research methodology", "methods", "materials and methods", "method",
    "research design", "system design", "design", "implementation", "system implementation", "testing", "evaluation", "results",
    "findings", "results and discussion", "data analysis", "analysis", "discussion", "conclusion", "conclusions", "recommendations",
    "summary, conclusion and recommendations", "conclusion and recommendations", "references", "bibliography", "appendix", "appendices",
    "acknowledgement", "acknowledgements", "acknowledgment", "dedication", "certification", "approval page", "declaration",
    "table of contents", "contents", "list of tables", "list of figures", "abbreviations", "work experience", "experience", "education",
    "skills", "projects", "profile", "organisation profile", "company profile", "organizational structure", "work done", "activities",
    "experience gained", "problems encountered", "challenges", "hypothesis", "procedure", "apparatus", "materials", "observations",
    "precautions", "aim of the project", "budget", "timeline", "work plan", "expected outcomes", "expected results",
  ].map((h) => h.toLowerCase()),
);

/** Parts of a document a panel does not question. */
const NOT_ASKED = /^(title page|references|bibliography|appendix|appendices|acknowledge?ments?|dedication|certification|approval page|declaration|(table of )?contents|list of (tables|figures)|abbreviations)\b/i;

const normal = (line: string) => line.toLowerCase().replace(/[:.]+$/, "").replace(/\s+/g, " ").trim();
const words = (line: string) => line.split(/\s+/).filter(Boolean).length;

function titleCase(text: string): string {
  if (text !== text.toUpperCase()) return text;
  return text
    .toLowerCase()
    .replace(/(^|[\s(/-])([a-z])/g, (_, pre: string, c: string) => pre + c.toUpperCase())
    .replace(/(?<=\s)(Of|And|The|In|On|To|For|A|An)\b(?!$)/g, (w: string) => w.toLowerCase());
}

/** Every word of four or more letters starts with a capital: "Design Of The System". */
function isTitleCase(text: string): boolean {
  const long = text.split(/\s+/).filter((w) => /^[A-Za-z]{4,}/.test(w));
  return long.length > 0 && long.every((w) => /^[A-Z]/.test(w));
}

/** The heading text a line stands for, or null when it is ordinary prose. */
export function headingOf(raw: string): string | null {
  const line = raw.trim();
  if (line.length < 3 || line.length > 90) return null;
  // A contents page lists headings with dot leaders and page numbers: those lines are not headings themselves.
  if (/(\.{3,}|…)\s*\d*$/.test(line)) return null;
  const md = MARKDOWN.exec(line);
  if (md) return md[1].replace(/[#*_]+/g, "").trim() || null;
  if (/[,;]$/.test(line) || (/\.$/.test(line) && !/^\d/.test(line))) return null;
  const chapter = CHAPTER.exec(line);
  if (chapter) return titleCase(line.replace(/\s+/g, " "));
  const numbered = NUMBERED.exec(line);
  if (numbered && words(numbered[2]) <= 12 && !/[.!?]\s/.test(numbered[2]) && /^[A-Z(]/.test(numbered[2])) {
    const rest = numbered[2].trim();
    // "1.2 Scope of the study" is a heading; "1. Increase funding for labs" in a list is not, unless it looks like one.
    const looksLikeHeading = numbered[1].includes(".") || KNOWN.has(normal(rest)) || rest === rest.toUpperCase() || isTitleCase(rest);
    if (looksLikeHeading) return `${numbered[1]} ${titleCase(rest)}`;
  }
  if (KNOWN.has(normal(line))) return titleCase(line.replace(/[:.]+$/, "").trim());
  const letters = line.replace(/[^A-Za-z]/g, "");
  if (letters.length >= 4 && line === line.toUpperCase() && words(line) <= 10 && !/\d{3,}/.test(line)) return titleCase(line.replace(/[:.]+$/, ""));
  return null;
}

interface Draft {
  title: string;
  lines: string[];
}

function finish(drafts: Draft[]): VivaSection[] {
  // Fold bare headings into what follows: "Chapter One" + "Introduction" becomes "Chapter One: Introduction".
  const merged: Draft[] = [];
  for (const draft of drafts) {
    const prev = merged.at(-1);
    if (prev && prev.lines.join("\n").trim().length < MIN_SECTION_CHARS) {
      const join = CHAPTER.test(prev.title) && !prev.title.includes(":") ? `${prev.title}: ${draft.title}` : draft.title;
      merged[merged.length - 1] = { title: join, lines: [...prev.lines, ...draft.lines] };
    } else merged.push({ ...draft });
  }
  let budget = OUTLINE_KEEP_CHARS;
  return merged
    .map((d) => ({ title: d.title, text: d.lines.join("\n").trim() }))
    .filter((d) => d.text.length >= MIN_SECTION_CHARS || NOT_ASKED.test(d.title))
    .slice(0, MAX_SECTIONS)
    .map((d, i) => {
      const text = d.text.slice(0, Math.max(0, Math.min(SECTION_KEEP_CHARS, budget)));
      budget -= text.length;
      return { id: `s${i + 1}`, title: d.title.slice(0, 90), text, askable: !NOT_ASKED.test(d.title) && text.length >= MIN_SECTION_CHARS };
    });
}

/** Numbered sub-headings ("2.3.1 …") are folded into their parent when a document has too many to be useful. */
function withoutDeepNumbers(drafts: Draft[]): Draft[] {
  const out: Draft[] = [];
  for (const d of drafts) {
    const deep = /^\d{1,2}\.\d{1,2}\.\d/.test(d.title) || (drafts.length > MAX_SECTIONS && /^\d{1,2}\.\d/.test(d.title));
    const prev = out.at(-1);
    if (deep && prev) prev.lines.push(d.title, ...d.lines);
    else out.push({ title: d.title, lines: [...d.lines] });
  }
  return out;
}

/** A document's sections, by its headings where it has them, otherwise in numbered parts. */
export function outlineDocument(raw: string): VivaSection[] {
  const text = prepareText(raw);
  const drafts: Draft[] = [];
  let current: Draft = { title: "Opening pages", lines: [] };
  for (const line of text.split("\n")) {
    const heading = headingOf(line);
    if (heading) {
      if (current.lines.length > 0 || current.title !== "Opening pages") drafts.push(current);
      current = { title: heading, lines: [] };
    } else current.lines.push(line);
  }
  drafts.push(current);

  // Everything before the first real heading (the title, the institution, "a project submitted to…") is the title page.
  const firstReal = drafts.findIndex((d) => KNOWN.has(normal(d.title)) || CHAPTER.test(d.title) || /^\d/.test(d.title));
  if (firstReal > 0) {
    const front = drafts.splice(0, firstReal);
    drafts.unshift({ title: "Title page", lines: front.flatMap((d) => (d.title === "Opening pages" ? d.lines : [d.title, ...d.lines])) });
  }

  const headed = drafts.filter((d) => d.title !== "Opening pages" && d.title !== "Title page");
  if (headed.length >= 2) {
    const sections = finish(withoutDeepNumbers(drafts));
    if (sections.filter((s) => s.askable).length >= 2) return sections;
  }
  return partsOf(text);
}

/** Fallback: equal parts, named by their opening words so a citation still means something. */
export function partsOf(text: string): VivaSection[] {
  const { sections } = planSections(text, 3_000, OUTLINE_KEEP_CHARS);
  return sections.slice(0, MAX_SECTIONS).map((chunk, i) => {
    const opening = chunk.split(/\s+/).slice(0, 6).join(" ").replace(/[^\w\s'’-]+$/, "");
    return { id: `s${i + 1}`, title: `Part ${i + 1}: “${opening}…”`, text: chunk, askable: true };
  });
}

/** One section per paragraph group, for the short text a secondary student writes about themselves. */
export function outlineBrief(raw: string, title = "What you told the panel"): VivaSection[] {
  const text = prepareText(raw).slice(0, SECTION_KEEP_CHARS);
  return [{ id: "s1", title, text, askable: true }];
}
