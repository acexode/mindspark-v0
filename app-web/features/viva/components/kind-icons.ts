import { BookOpenText, Buildings, Code, Factory, Flask, GraduationCap, Medal, MicrophoneStage, PresentationChart, Scroll } from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import type { VivaKindId } from "@/lib/domain/viva/types";

/** One icon per kind of session, for the choice cards and the setup header (server components). */
export const KIND_ICONS: Record<VivaKindId, Icon> = {
  "project-defence": GraduationCap,
  proposal: Scroll,
  siwes: Factory,
  seminar: PresentationChart,
  "oral-exam": BookOpenText,
  "technical-interview": Code,
  scholarship: Medal,
  admission: Buildings,
  "project-presentation": Flask,
  "oral-english": MicrophoneStage,
};
