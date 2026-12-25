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

/** The tutor mode a dialogue skill runs on (mirrors lib/domain/tutor TutorMode). */
export type DialogueMode = "explain" | "hint" | "check-my-thinking";

/**
 * How a dialogue skill sits on the tutor (plan §4.4): the tutor's own provider
 * chain, streaming, scope check and fallback, with a persona and rules on top.
 * The prompt lives in the skill's own file and is versioned with it.
 */
export interface DialogueSpec {
  /** "session" stays on for every turn until the student leaves it; "once" shapes a single reply. */
  span: "session" | "once";
  mode: DialogueMode;
  /** Rule block that replaces the mode's rule in the system prompt. Absent for plain shortcuts into a mode. */
  rule?: string;
  /** The same rule for a Cambridge IGCSE student, where it names Nigerian life. */
  igcseRule?: string;
  /** What the student is taken to have asked when they start the skill without typing anything. */
  opener: string;
  /** Composer placeholder while the skill is on. */
  placeholder: string;
}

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
  /** Dialogue skills only: how the skill runs in the tutor conversation. */
  dialogue?: DialogueSpec;
}
