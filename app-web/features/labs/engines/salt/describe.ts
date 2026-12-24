import type { Salt } from "@/lib/domain/simulations/salt-analysis/ions";
import { observe, type StepId } from "@/lib/domain/simulations/salt-analysis/reactions";

/**
 * What the drawing shows, in plain words: for screen readers, and for a student who cannot tell the colours apart.
 * It says what happens, not what to write: the notebook's own phrases are the student's to choose.
 */
const SEEN: Readonly<Record<string, string>> = {
  "dissolves-clear": "The solid is gone. The liquid is clear, like water.",
  "dissolves-blue": "The solid is gone. The liquid is clear and blue.",
  "dissolves-green": "The solid is gone. The liquid is clear, with a faint green colour.",
  "dissolves-yellow": "The solid is gone. The liquid is clear and yellow-brown.",
  insoluble: "The liquid goes cloudy, then all the solid sinks back to the bottom.",
  "fizzes-clear": "Bubbles rush up and the solid is eaten away. The liquid left is clear, like water.",
  "fizzes-blue": "Bubbles rush up and the solid is eaten away. The liquid left is clear and blue.",
  "fizzes-green": "Bubbles rush up and the solid is eaten away. The liquid left has a faint green colour.",
  "not-dissolved": "The solid stays at the bottom.",
  "ppt-white": "A white solid forms and drifts down through the liquid.",
  "ppt-blue": "A light blue solid, like jelly, forms and drifts down.",
  "ppt-green": "A dull grey-green solid, like jelly, forms and drifts down.",
  "ppt-rust": "A rust-coloured solid, like jelly, forms and drifts down.",
  "ppt-cream": "An off-white solid, the colour of cream, forms and drifts down through the liquid.",
  "ppt-yellow": "A pale yellow solid forms and drifts down through the liquid.",
  "ppt-golden": "A bright, golden-yellow solid forms at once and drifts down.",
  "ppt-in-brown": "The liquid turns brown, and an off-white solid drifts down through it.",
  "turns-brown": "The liquid turns deep brown. No solid forms.",
  "golden-crystals": "The yellow solid fades away in the hot liquid. As the tube cools, glittering golden crystals come down.",
  partly: "The solid thins a little, but most of it is still there.",
  "ppt-none": "The liquid stays as it was. No solid forms.",
  clears: "The solid fades away until the liquid is clear.",
  "clears-deep-blue": "The solid fades away and the liquid turns a deep, inky blue.",
  stays: "The solid is still there, at the bottom of the tube.",
  "still-none": "The liquid is still clear. There is no solid.",
  "litmus-blue": "A gas with a sharp smell comes off, and the red paper at the mouth of the tube turns blue.",
  "litmus-same": "The red paper at the mouth of the tube stays red.",
  fizz: "Bubbles rush up through the liquid. The gas has no colour and no smell.",
  "sulphur-smell": "A few bubbles rise. The gas has no colour, but it catches your throat like a struck match.",
  "no-change": "Nothing happens. The liquid stays as it was.",
  "ppt-clears-hot": "As the liquid gets hot the white solid fades away.",
  milky: "The lime water in the second tube goes cloudy white.",
  "dichromate-green": "The orange paper turns green.",
  "dichromate-same": "The orange paper stays orange.",
  ring: "A brown band forms where the heavy acid meets the liquid above it.",
  "no-ring": "The two layers meet with no brown band between them.",
  "flame-green": "The blue flame turns blue-green.",
  "flame-brick": "The blue flame turns a dull, brick-like red.",
  "flame-pale": "The blue flame turns pale and whitish blue.",
  "flame-yellow": "The blue flame turns a strong golden yellow, like a street lamp.",
  "flame-lilac": "The blue flame turns a soft, pinkish purple.",
  "flame-none": "The flame stays as it was.",
  "colour-water": "The crystals lose their colour and crumble. Clear drops gather near the top of the tube.",
  water: "The crystals crumble to a white solid. Clear drops gather near the top of the tube.",
  "brown-fumes": "Brown gas fills the tube.",
  sublimes: "The white solid disappears from the bottom, and a white ring of solid grows higher up the glass.",
  steamy: "White, steamy fumes pour from the mouth of the tube.",
  "red-brown": "The pale green crystals crumble and turn rust-coloured. Drops gather near the top, and the gas makes you cough.",
  choking: "The solid slowly melts away. You can see no coloured gas, but the smell is sharp.",
  "litmus-to-blue": "The red paper turns blue. The blue paper does not change.",
  "litmus-to-red": "The blue paper turns red. The red paper does not change.",
  relights: "The splint catches fire again.",
  "goes-out": "The glow on the splint dies.",
};

const EXTRA: Partial<Record<StepId, (salt: Salt) => string>> = {
  "naoh.warm": (s) => (s.cation === "cu2" ? " The blue solid turns black as it gets hot." : ""),
  "heat.strong": (s) => (s.heat?.residue === "yellow-hot" ? " The solid left is yellow while hot, and white when it cools." : s.heat?.residue === "litharge" ? " The crystals crackle. The solid left is red-brown while hot, and yellow when it cools." : s.heat?.residue === "black" ? " A black solid is left." : ""),
};

export function describeStep(step: StepId, salt: Salt): string {
  const seen = observe(step, salt);
  return seen ? `${SEEN[seen] ?? ""}${EXTRA[step]?.(salt) ?? ""}` : "";
}
