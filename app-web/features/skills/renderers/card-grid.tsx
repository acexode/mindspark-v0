import { MathText } from "@/components/ui/math-text";
import type { CardSet, SkillCard } from "@/lib/content/skills-schema";
import { StickyBoard, type BoardNote } from "./sticky-board";

const TAG_LABELS: Record<NonNullable<SkillCard["tag"]>, string> = {
  definition: "Definition",
  formula: "Formula",
  fact: "Key fact",
  tip: "Tip",
  warning: "Watch out",
  mnemonic: "Memory trick",
};

/** Colour when a card names none: warnings pink, formulas orange, and so on. */
const TAG_COLOURS: Record<NonNullable<SkillCard["tag"]>, number> = { definition: 1, formula: 5, fact: 3, tip: 4, warning: 2, mnemonic: 6 };

/** Small, fixed tilts so the board looks stuck up by hand, the same on every visit. */
const TILTS = [-1.6, 1.1, -0.5, 1.7, -1.1, 0.6, -2, 1.3, -0.8, 1.9, -1.4, 0.4];

/** The card grid renderer, sticky-notes variant. Notes are rendered here (KaTeX on the server); the board adds the interaction. */
export function CardGrid({ set }: { set: CardSet }) {
  const notes: BoardNote[] = set.cards.map((card, index) => ({
    id: card.id,
    tagLabel: card.tag ? TAG_LABELS[card.tag] : null,
    warning: card.tag === "warning",
    colour: card.colour ?? (card.tag ? TAG_COLOURS[card.tag] : (index % 6) + 1),
    tilt: TILTS[index % TILTS.length],
    content: <MathText text={card.front} />,
    back: card.back ? <MathText text={card.back} /> : null,
  }));

  return <StickyBoard title={set.title} notes={notes} />;
}
