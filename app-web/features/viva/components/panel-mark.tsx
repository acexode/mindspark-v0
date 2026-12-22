import { initials, persona } from "@/lib/domain/viva/personas";
import type { PersonaId } from "@/lib/domain/viva/types";

/**
 * An examiner's mark: their initials in a disc tinted by their seat on the panel (chair, second, third), so the
 * student can tell at a glance who is asking. Plain markup: used on server and client pages alike.
 */
export function PanelMark({ id, seat, size = "md", speaking = false }: { id: PersonaId; seat: number; size?: "sm" | "md" | "lg"; speaking?: boolean }) {
  const p = persona(id);
  return (
    <span className={`viva-mark viva-mark--${size}${speaking ? " is-speaking" : ""}`} data-seat={seat % 3} aria-hidden>
      {initials(p.name)}
    </span>
  );
}
