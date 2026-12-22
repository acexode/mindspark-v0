import katex from "katex";
import { LINE_HEIGHT, textFont } from "./paint-items";

/** The size of a label on the paper, measured once when it is written so it can be picked up later. */
const AT = 100;

export function measureText(text: string, size: number): { w: number; h: number } {
  const ctx = document.createElement("canvas").getContext("2d");
  const lines = text.split("\n");
  if (!ctx) return { w: Math.max(...lines.map((l) => l.length)) * size * 0.45, h: lines.length * size * LINE_HEIGHT };
  const hand = getComputedStyle(document.querySelector(".bd-surface") ?? document.documentElement).getPropertyValue("--font-handwriting");
  ctx.font = textFont(AT, { hand });
  return { w: (Math.max(...lines.map((l) => ctx.measureText(l).width)) / AT) * size, h: lines.length * LINE_HEIGHT * size };
}

/** The maths laid out off the screen exactly as it is on the board. The caller removes it. */
export function mathsProbe(latex: string, px: number): HTMLElement {
  const probe = document.createElement("div");
  probe.className = "bd-maths bd-maths--probe";
  probe.style.fontSize = `${px}px`;
  probe.innerHTML = `<div class="math-block">${katex.renderToString(latex, { displayMode: true, throwOnError: false, output: "html" })}</div>`;
  document.body.append(probe);
  return probe;
}

export function measureMaths(latex: string, size: number): { w: number; h: number } {
  const probe = mathsProbe(latex, AT);
  const box = probe.getBoundingClientRect();
  probe.remove();
  return { w: (box.width / AT) * size, h: (box.height / AT) * size };
}
