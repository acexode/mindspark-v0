import { existsSync } from "node:fs";
import path from "node:path";
import katex from "katex";
import type { ContentIndex } from "./loader";
import { MAX_REVISION_POINTS, citedSubtopicIds, revisionPointCount, type RevisionSection } from "./revision-schema";

export interface RevisionIssue {
  scope: string;
  message: string;
}

const PUBLIC_DIR = path.join(process.cwd(), "public");
const INLINE_MATH = /\$([^$]+)\$/g;

/**
 * Reference checks for revision cards. A card summarises its topic's lessons,
 * so every item must cite a subtopic of that topic that has a lesson, every
 * diagram file must exist, and all maths must render.
 */
export function validateRevisionCards(index: ContentIndex): RevisionIssue[] {
  const issues: RevisionIssue[] = [];

  for (const [topicId, card] of index.revisionByTopicId) {
    const entry = index.topicById.get(topicId);
    if (!entry) {
      issues.push({ scope: card.id, message: `Revision card references unknown topic: ${topicId}` });
      continue;
    }
    const points = revisionPointCount(card);
    if (points > MAX_REVISION_POINTS) {
      issues.push({ scope: card.id, message: `Has ${points} points; a revision card holds at most ${MAX_REVISION_POINTS}` });
    }
    const subtopicIds = new Set(entry.topic.subtopics.map((s) => s.id));

    for (const cited of citedSubtopicIds(card)) {
      if (!subtopicIds.has(cited)) {
        issues.push({ scope: card.id, message: `Cites a subtopic outside ${topicId}: ${cited}` });
      } else if (!index.lessonBySubtopicId.has(cited)) {
        issues.push({ scope: card.id, message: `Cites a subtopic with no lesson to draw on: ${cited}` });
      }
    }

    for (const section of card.sections) {
      if (section.kind === "diagram" && !existsSync(path.join(PUBLIC_DIR, section.src))) {
        issues.push({ scope: card.id, message: `Diagram file not found: public${section.src}` });
      }
      if (section.kind === "table" && section.rows.some((row) => row.length !== section.headers.length)) {
        issues.push({ scope: card.id, message: `Table "${section.title}" has a row whose length differs from its headers` });
      }
      for (const latex of sectionMaths(section)) {
        const error = latexError(latex);
        if (error) issues.push({ scope: card.id, message: `Maths does not render in "${section.title}": ${error}` });
      }
    }
  }

  return issues;
}

function sectionMaths(section: RevisionSection): string[] {
  const maths: string[] = [];
  if (section.kind === "formulas") maths.push(...section.items.map((item) => item.latex));
  for (const text of sectionText(section)) {
    for (const match of text.matchAll(INLINE_MATH)) maths.push(match[1]);
  }
  return maths;
}

function sectionText(section: RevisionSection): string[] {
  switch (section.kind) {
    case "definitions":
      return section.items.flatMap((item) => [item.term, item.text]);
    case "formulas":
      return section.items.flatMap((item) => [item.label, item.note ?? ""]);
    case "facts":
    case "tips":
      return section.items.map((item) => item.text);
    case "table":
      return [...section.headers, ...section.rows.flat()];
    case "diagram":
      return [section.caption ?? ""];
  }
}

function latexError(latex: string): string | null {
  try {
    katex.renderToString(latex, { throwOnError: true });
    return null;
  } catch (error) {
    return `${latex} (${(error as Error).message.split("\n")[0]})`;
  }
}
