import type { Highlight, Ink } from "@/lib/domain/board/types";

/** The board's colours and fonts, read from the tokens so level, dark mode and high contrast all reach the canvas. */
const NAMES = {
  ink: "--bd-ink",
  blue: "--bd-blue",
  red: "--bd-red",
  green: "--bd-green",
  violet: "--bd-violet",
  sun: "--bd-sun",
  leaf: "--bd-leaf",
  rose: "--bd-rose",
  pencil: "--bd-pencil",
  sheet: "--bd-sheet",
  square: "--bd-square",
  square2: "--bd-square-2",
  rule: "--bd-rule",
  margin: "--bd-margin",
  graph: "--bd-graph",
  graph2: "--bd-graph-2",
  axis: "--bd-axis",
  region: "--bd-region",
  /** How strong the tint of a region is, and its ruled lines: 0 to 1. */
  wash: "--bd-wash",
  hatch: "--bd-hatch",
  steel: "--bd-steel",
  steel2: "--bd-steel-2",
  brass: "--bd-brass",
  ruler: "--bd-ruler",
  rulerEdge: "--bd-ruler-edge",
  brand: "--brand",
  good: "--success",
  bad: "--error",
  muted: "--text-muted",
  surface: "--surface",
  text: "--text",
  hand: "--font-handwriting",
  maths: "--font-math",
  ui: "--font-ui",
} as const;

export type Palette = Record<keyof typeof NAMES, string>;

export function readPalette(element: Element): Palette {
  const style = getComputedStyle(element);
  return Object.fromEntries(Object.entries(NAMES).map(([key, name]) => [key, style.getPropertyValue(name).trim()])) as Palette;
}

export const inkOf = (palette: Palette, ink: Ink | Highlight): string => palette[ink];

/** Calls back when anything that changes the palette does (theme, contrast, dyslexia font). */
export function watchPalette(callback: () => void): () => void {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-contrast", "data-dyslexia", "data-level", "style"] });
  return () => observer.disconnect();
}
