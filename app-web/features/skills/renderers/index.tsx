import type { ReactNode } from "react";
import type { PreparedSkill } from "@/lib/content/skills-schema";
import type { SkillDefinition } from "@/lib/domain/skills/types";
import { CardGrid } from "./card-grid";
import { NotesControls } from "./notes-controls";
import { NotesSheet } from "./notes-sheet";

/** Renderer views that exist, as `renderer:variant`. The registry guard test checks every available skill has one. */
export const RENDERER_VIEWS = [
  "notes:handwritten",
  "notes:cheatsheet",
  "cards:sticky",
  // Dialogue skills render in the tutor conversation (renderers/dialogue.tsx).
  "dialogue:socrates",
  "dialogue:analogy",
  "dialogue:hint",
  "dialogue:check-work",
] as const;

export function rendererKey(skill: Pick<SkillDefinition, "renderer" | "variant">): string {
  return `${skill.renderer}:${skill.variant ?? ""}`;
}

/** Shows a prepared output with its skill's renderer, or null when the pair does not fit. */
export function renderPrepared(skill: SkillDefinition, prepared: PreparedSkill, context?: string): ReactNode {
  if (prepared.kind === "notes" && skill.renderer === "notes") {
    const variant = skill.variant === "cheatsheet" ? "cheatsheet" : "handwritten";
    const sheet = <NotesSheet sheet={prepared.output} variant={variant} context={context} />;
    return variant === "handwritten" ? <NotesControls>{sheet}</NotesControls> : sheet;
  }
  if (prepared.kind === "cards" && skill.renderer === "cards") {
    return <CardGrid set={prepared.output} />;
  }
  return null;
}
