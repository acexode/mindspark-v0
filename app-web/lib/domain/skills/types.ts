/**
 * Mindspark Skills: named learning tools a student can use on a lesson, a
 * passage, their own notes, a question or their own records. Definitions are
 * behaviour, not educational content, so they live in code (one file per
 * skill under ./catalogue). See docs/skills-implementation-plan.md §3.1.
 */

export type SkillInputKind = "subtopic" | "selection" | "material" | "question" | "own-text" | "records";
export type SkillEngine = "deterministic" | "prepared" | "live" | "hybrid";
export type RendererKind = "notes" | "cards" | "diagram" | "dialogue" | "quiz" | "session" | "forecast";
export type SkillOffline = "full" | "prepared-only" | "degraded" | "online-only";
export type SkillCategory = "understand" | "visual" | "revise" | "exam" | "maths-science" | "university";
export type SkillLevel = "jss" | "sss" | "ug";
/** "available" skills can be opened today; "planned" ones are listed as coming soon. */
export type SkillStatus = "available" | "planned";

export const RENDERER_KINDS: readonly RendererKind[] = ["notes", "cards", "diagram", "dialogue", "quiz", "session", "forecast"];

export interface SkillDefinition {
  /** Stable id, used in URLs and content file names: "sticky-notes". */
  id: string;
  /** The typed command: "/make-sticky-notes". */
  command: string;
  aliases: string[];
  /** Plain name shown everywhere in the app: "Sticky notes". */
  name: string;
  /** One line for the library. */
  summary: string;
  /** Phosphor icon name. */
  icon: string;
  category: SkillCategory;
  levels: SkillLevel[];
  inputs: SkillInputKind[];
  engine: SkillEngine;
  renderer: RendererKind;
  /** Renderer style, e.g. "handwritten", "sticky". */
  variant?: string;
  offline: SkillOffline;
  promptVersion?: string;
  /** True only for quiz skills drawing on reviewed bank questions. */
  affectsMastery: boolean;
  wave: 1 | 2 | 3 | 4;
  status: SkillStatus;
}
