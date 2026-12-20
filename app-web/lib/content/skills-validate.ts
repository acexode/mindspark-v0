import katex from "katex";
import { getSkill } from "../domain/skills/catalogue";
import { isGrounded, wordCount } from "../domain/skills/grounding";
import type { ContentIndex } from "./loader";
import type { ContentBlock, Lesson } from "./schema";
import { MAX_CARD_WORDS, MAX_NOTES_ITEMS, MIN_CARDS, type NotesItem, type PreparedSkill } from "./skills-schema";

export interface SkillContentIssue {
  scope: string;
  message: string;
}

const INLINE_MATH = /\$([^$]+)\$/g;
/** `**bold $x$**` breaks: maths is split out before emphasis is applied, so bold must not wrap maths. */
const BOLD_SPAN = /\*\*([^*]+)\*\*/g;

/**
 * Reference checks for prepared skill outputs. A prepared output summarises
 * one lesson and never adds to it, so: the subtopic and its lesson exist, the
 * skill is registered and renders this kind of output, every item that states
 * something quotes the lesson it came from, figures are the lesson's own, all
 * maths renders, and the output stays within its size limits.
 */
export function validatePreparedSkills(index: ContentIndex): SkillContentIssue[] {
  const issues: SkillContentIssue[] = [];

  for (const prepared of index.preparedSkillById.values()) {
    const scope = prepared.id;
    const report = (message: string) => issues.push({ scope, message });

    const skill = getSkill(prepared.skill);
    if (!skill) {
      report(`Unknown skill: ${prepared.skill}`);
      continue;
    }
    if (skill.renderer !== prepared.kind) report(`Skill ${skill.id} renders "${skill.renderer}", not "${prepared.kind}"`);
    if (skill.engine !== "prepared" && skill.engine !== "hybrid") report(`Skill ${skill.id} is ${skill.engine}; only prepared or hybrid skills have prepared content`);

    if (!index.subtopicById.has(prepared.subtopicId)) {
      report(`Unknown subtopic: ${prepared.subtopicId}`);
      continue;
    }
    const lesson = index.lessonBySubtopicId.get(prepared.subtopicId);
    if (!lesson) {
      report(`Subtopic has no lesson to draw on: ${prepared.subtopicId}`);
      continue;
    }

    const sources = lessonText(lesson);
    const checkRef = (ref: string | undefined, what: string, required: boolean) => {
      if (!ref) {
        if (required) report(`${what} has no sourceRef: quote the lesson it came from`);
        return;
      }
      if (!isGrounded(ref, sources)) report(`${what}: sourceRef not found in the lesson: "${ref}"`);
    };

    if (prepared.kind === "notes") {
      const items = prepared.output.sections.flatMap((section) => section.items);
      if (items.length > MAX_NOTES_ITEMS) report(`Has ${items.length} items; a notes sheet holds at most ${MAX_NOTES_ITEMS}`);
      const figures = new Set(lesson.blocks.flatMap((block) => (block.type === "image" ? [block.src] : [])));

      prepared.output.sections.forEach((section, s) => {
        section.items.forEach((item, i) => {
          const what = `Section ${s + 1} "${section.heading}", item ${i + 1}`;
          if (item.kind === "figure") {
            if (!figures.has(item.figureId)) report(`${what}: figure is not one of this lesson's images: ${item.figureId}`);
          } else {
            checkRef(item.sourceRef, what, item.kind !== "arrow-note");
          }
          if (i === 0 && item.kind === "arrow-note") report(`${what}: an arrow note must follow the item it points at`);
        });
      });
    } else {
      const ids = new Set<string>();
      for (const card of prepared.output.cards) {
        const what = `Card ${card.id}`;
        if (ids.has(card.id)) report(`${what}: duplicate card id`);
        ids.add(card.id);
        checkRef(card.sourceRef, what, true);
        if (skill.variant === "sticky" && wordCount(card.front) > MAX_CARD_WORDS) {
          report(`${what}: ${wordCount(card.front)} words; a sticky note holds at most ${MAX_CARD_WORDS}`);
        }
      }
      if (skill.variant === "sticky" && prepared.output.cards.length < MIN_CARDS) {
        report(`Has ${prepared.output.cards.length} notes; a sticky-note board needs at least ${MIN_CARDS}`);
      }
    }

    for (const text of preparedText(prepared)) {
      if ([...text.matchAll(BOLD_SPAN)].some((match) => match[1].includes("$"))) report(`Bold must not wrap maths: ${text}`);
    }

    for (const latex of preparedMaths(prepared)) {
      const error = latexError(latex);
      if (error) report(`Maths does not render: ${error}`);
    }
  }

  return issues;
}

/** Every piece of text a lesson shows, block by block, for grounding quotes. */
export function lessonText(lesson: Lesson): string[] {
  return [lesson.title, ...lesson.blocks.flatMap(blockText)];
}

function blockText(block: ContentBlock): string[] {
  switch (block.type) {
    case "hook":
      return [block.text];
    case "text":
      return [block.markdown];
    case "math":
      return [block.latex, block.caption ?? ""];
    case "image":
      return [block.alt, block.caption ?? ""];
    case "video":
      return [block.title, block.transcript ?? ""];
    case "table":
      return [block.caption ?? "", ...block.headers, ...block.rows.flat()];
    case "list":
      return block.items;
    case "callout":
      return [block.title, block.text];
    case "worked_example":
      return [block.title, block.prompt, ...block.steps.flatMap((step) => [step.text, step.latex ?? ""]), block.answer];
    case "interactive":
      return [block.fallbackText];
    case "summary":
      return block.points;
    case "check":
      return [];
  }
}

function preparedMaths(prepared: PreparedSkill): string[] {
  const maths: string[] = [];
  const inline = (text: string | undefined) => {
    for (const match of (text ?? "").matchAll(INLINE_MATH)) maths.push(match[1]);
  };
  if (prepared.kind === "notes") {
    for (const item of prepared.output.sections.flatMap((section) => section.items)) {
      if (item.kind === "math") maths.push(item.latex);
      for (const text of itemText(item)) inline(text);
    }
  } else {
    for (const card of prepared.output.cards) {
      inline(card.front);
      inline(card.back);
    }
  }
  return maths;
}

function preparedText(prepared: PreparedSkill): string[] {
  if (prepared.kind === "notes") return prepared.output.sections.flatMap((section) => section.items.flatMap(itemText));
  return prepared.output.cards.flatMap((card) => [card.front, card.back ?? ""]);
}

function itemText(item: NotesItem): string[] {
  switch (item.kind) {
    case "point":
    case "arrow-note":
      return [item.text];
    case "math":
      return [item.note ?? ""];
    case "definition":
      return [item.term, item.meaning];
    case "figure":
      return [item.caption];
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
