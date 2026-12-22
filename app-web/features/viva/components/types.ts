import type { personaView } from "@/lib/domain/viva/view";
import type { PersonaId } from "@/lib/domain/viva/types";

/** An examiner as the browser gets them: name, role and what they listen for. */
export type PanelPerson = ReturnType<typeof personaView>;

/** Seat on the panel (the chair is 0), which sets the colour of their mark. */
export function seatOf(panel: readonly PanelPerson[], id: PersonaId): number {
  return Math.max(0, panel.findIndex((p) => p.id === id));
}

export function personOf(panel: readonly PanelPerson[], id: PersonaId): PanelPerson {
  return panel.find((p) => p.id === id) ?? panel[0];
}
