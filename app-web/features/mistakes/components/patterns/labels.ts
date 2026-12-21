import type { AgendaKind } from "@/lib/domain/misconceptions/followup";

/** Pattern ids hold dots, which are safe in a path segment; encoded anyway in case a catalogue ever widens. */
export const patternHref = (id: string) => `/mistakes/patterns/${encodeURIComponent(id)}`;
export const checkHref = (id: string) => `${patternHref(id)}/check`;

/** The words for each kind of pattern work, shared by Home, the planner and the Patterns tab. */
export function agendaLabel(kind: AgendaKind): { eyebrow: string; action: string; href: (id: string) => string } {
  switch (kind) {
    case "follow-up":
      return { eyebrow: "Follow-up due today", action: "Answer one question", href: checkHref };
    case "finish-check":
      return { eyebrow: "Check half done", action: "Finish the check", href: checkHref };
    case "check":
      return { eyebrow: "A possible pattern", action: "Check it now", href: checkHref };
    default:
      return { eyebrow: "A pattern to fix", action: "Start the fix", href: patternHref };
  }
}
