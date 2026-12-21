/**
 * Splits a tutor reply into the few markdown blocks models actually write: `#`–`###` headings, `- `/`* `/`• ` and
 * `1. `/`1) ` lists, and paragraphs. Inline text (bold, italics, code, maths) is left for MathText, which escapes it.
 *
 * Rules that keep it safe while a reply is still streaming and when models drift:
 * - anything unrecognised is a paragraph; nothing is ever dropped;
 * - a displayed formula (`$$…$$`, `\[…\]`) that spans lines is never split, even if a line inside looks like a list;
 * - an indented line after a list item continues that item; a nested list is flattened into its parent;
 * - inside a paragraph, single line breaks are kept (MathText shows them), as before.
 */
export type ReplyBlock =
  | { kind: "heading"; level: 1 | 2 | 3; text: string }
  | { kind: "list"; ordered: false; items: string[] }
  | { kind: "list"; ordered: true; start: number; items: string[] }
  | { kind: "paragraph"; text: string };

const HEADING = /^(#{1,3})\s+(.+?)\s*#*\s*$/;
const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*(\d{1,3})[.)]\s+(.*)$/;

/** True while `text` has opened a displayed formula it has not closed. */
function inDisplayMath(text: string): boolean {
  const dollars = (text.match(/\$\$/g) ?? []).length;
  const opens = (text.match(/\\\[/g) ?? []).length;
  const closes = (text.match(/\\\]/g) ?? []).length;
  return dollars % 2 === 1 || opens > closes;
}

export function replyBlocks(text: string): ReplyBlock[] {
  const blocks: ReplyBlock[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length > 0) blocks.push({ kind: "paragraph", text: paragraph.join("\n") });
    paragraph = [];
  };
  const last = () => blocks[blocks.length - 1];

  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    // Inside an open displayed formula, every line belongs to whatever holds the formula.
    const open = last();
    if (paragraph.length > 0 && inDisplayMath(paragraph.join("\n"))) {
      paragraph.push(raw);
      continue;
    }
    if (paragraph.length === 0 && open?.kind === "list" && inDisplayMath(open.items[open.items.length - 1])) {
      open.items[open.items.length - 1] += `\n${raw}`;
      continue;
    }

    const line = raw.trim();
    const heading = HEADING.exec(line);
    const bullet = BULLET.exec(raw);
    const numbered = NUMBERED.exec(raw);

    if (!line) {
      flush();
    } else if (heading) {
      flush();
      blocks.push({ kind: "heading", level: heading[1].length as 1 | 2 | 3, text: heading[2].replace(/^\*\*(.+)\*\*$/, "$1") });
    } else if (bullet || numbered) {
      flush();
      const ordered = Boolean(numbered);
      const item = (numbered ? numbered[2] : bullet![1]).trim();
      const nested = /^\s{2,}/.test(raw);
      const current = last();
      if (current?.kind === "list" && (current.ordered === ordered || nested)) current.items.push(item);
      else if (ordered) blocks.push({ kind: "list", ordered: true, start: Number(numbered![1]), items: [item] });
      else blocks.push({ kind: "list", ordered: false, items: [item] });
    } else if (/^\s+/.test(raw) && paragraph.length === 0 && last()?.kind === "list") {
      const list = last() as Extract<ReplyBlock, { kind: "list" }>;
      list.items[list.items.length - 1] += ` ${line}`;
    } else {
      paragraph.push(line);
    }
  }
  flush();
  return blocks;
}

/** True when the reply has any block structure; plain replies keep the old single-span rendering. */
export function hasBlocks(blocks: readonly ReplyBlock[]): boolean {
  return blocks.some((b) => b.kind !== "paragraph") || blocks.length > 1;
}
