/**
 * Which blocks of a remedy lesson to show in the fix-it pathway. The catalogue names whole lessons (blocks have no
 * stable ids), so the blocks are chosen here, by code: the ones that share the most words with the misconception,
 * with warnings and worked examples ahead of plain text. Deterministic, and shown in the lesson's own order.
 */

/** The parts of a lesson block this needs; matches `ContentBlock` without importing the content schema. */
export type RemedyBlock =
  | { type: "text"; markdown: string }
  | { type: "callout"; variant: string; title: string; text: string }
  | { type: "worked_example"; title: string; prompt: string; steps: Array<{ text: string; latex?: string }>; answer: string }
  | { type: "list"; items: string[] }
  | { type: string };

export const MAX_REMEDY_BLOCKS = 2;
/** Words a second block must share with the misconception to be shown beside the best one. */
const MIN_SECOND_OVERLAP = 2;

const STOP = new Set(
  "a an and are as at be by for from has have in into is it its of on or so that the their them then this to was were when with you your sometimes instead only not do does become becomes get gets student".split(" "),
);

/** Lower-case word stems, without maths markup, short words or common words. */
export function stems(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/\$[^$]*\$/g, " ")
    .replace(/\\[a-z]+/g, " ")
    .split(/[^a-z]+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
  // "squaring", "squares" and "square" all become "squar".
  return new Set(words.map((w) => w.replace(/(ing|ed|es|s)$/, "").replace(/e$/, "")));
}

function blockText(block: RemedyBlock): string | null {
  switch (block.type) {
    case "text":
      return "markdown" in block ? block.markdown : null;
    case "callout":
      return "text" in block && "title" in block ? `${block.title} ${block.text}` : null;
    case "worked_example":
      return "steps" in block ? `${block.title} ${block.prompt} ${block.steps.map((s) => s.text).join(" ")}` : null;
    case "list":
      return "items" in block ? block.items.join(" ") : null;
    default:
      return null;
  }
}

/** Warnings and exam tips are written about mistakes, and worked examples show the right way; plain text and lists explain in general. */
const MISTAKE_CALLOUTS = new Set(["warning", "exam-tip"]);
const bonus = (block: RemedyBlock) =>
  block.type === "callout" && "variant" in block && MISTAKE_CALLOUTS.has(block.variant) ? 2 : block.type === "worked_example" ? 1 : block.type === "callout" ? 0 : -1;

/** Indexes of the blocks to show, in lesson order. Empty when the lesson has nothing that fits. */
export function pickRemedyBlocks(blocks: readonly RemedyBlock[], misconceptionText: string, max = MAX_REMEDY_BLOCKS): number[] {
  const target = stems(misconceptionText);
  const scored = blocks.flatMap((block, index) => {
    const text = blockText(block);
    if (!text) return [];
    let overlap = 0;
    for (const stem of stems(text)) if (target.has(stem)) overlap += 1;
    return [{ index, overlap, score: overlap + bonus(block) }];
  });
  const matching = scored.filter((s) => s.overlap > 0);
  const ranked = (matching.length > 0 ? matching : scored.filter((s) => s.score > 0)).sort((a, b) => b.score - a.score || a.index - b.index);
  const best = ranked[0];
  if (!best) return [];
  // A second block has to earn its place: a word or two in common (like "square" in a block about square roots) is chance.
  const enough = Math.max(MIN_SECOND_OVERLAP, Math.ceil(best.score / 2));
  const chosen = [best, ...ranked.slice(1).filter((s) => matching.length === 0 || (s.overlap >= MIN_SECOND_OVERLAP && s.score >= enough))].slice(0, max);
  return chosen.map((s) => s.index).sort((a, b) => a - b);
}
