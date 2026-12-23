import { CONVERTERS, type ConverterId } from "./convert";

/** What the calculator can be. The first six work things out; the rest turn one unit into another. */
export type ModeId = "standard" | "scientific" | "graph" | "bases" | "statistics" | "dates" | "currency" | ConverterId;

export interface Mode {
  id: ModeId;
  name: string;
  /** May be used on an exam paper: WAEC and NECO allow a scientific calculator, not one that draws graphs or converts. */
  exam?: true;
}
export const CALCULATORS: Mode[] = [
  { id: "standard", name: "Standard", exam: true },
  { id: "scientific", name: "Scientific", exam: true },
  { id: "graph", name: "Graphing" },
  { id: "bases", name: "Number bases" },
  { id: "statistics", name: "Statistics" },
  { id: "dates", name: "Dates" },
];
export const CONVERTER_MODES: Mode[] = [{ id: "currency", name: "Currency" }, ...CONVERTERS.map(({ id, name }) => ({ id, name }))];

export const modeOf = (id: ModeId): Mode => [...CALCULATORS, ...CONVERTER_MODES].find((m) => m.id === id) ?? CALCULATORS[1]!;
/** The mode to open in: on an exam paper, never one the exam does not allow. */
export const openIn = (id: ModeId, exam: boolean): ModeId => (exam && !modeOf(id).exam ? "scientific" : id);
