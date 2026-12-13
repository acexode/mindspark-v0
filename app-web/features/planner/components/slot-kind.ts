import { ArrowsClockwise, BookOpenText, ClockCounterClockwise, PencilSimpleLine, Timer } from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import type { SlotKind } from "@/lib/domain/planner/types";

export const SLOT_KIND: Record<SlotKind, { label: string; action: string; icon: Icon }> = {
  learn: { label: "Learn", action: "Open lesson", icon: BookOpenText },
  practise: { label: "Practise", action: "Practise", icon: PencilSimpleLine },
  revise: { label: "Revise", action: "Revise", icon: ArrowsClockwise },
  review: { label: "Review", action: "Review", icon: ClockCounterClockwise },
  quiz: { label: "Timed quiz", action: "Start quiz", icon: Timer },
};

export const minutesLabel = (m: number) => (m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60)} h ${m % 60} min`);

export const dayDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));

export const longDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
