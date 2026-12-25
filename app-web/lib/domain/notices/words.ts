import { plural } from "@/lib/domain/classes/labels";

/**
 * What a notice may hold: short, plain text. Line breaks are kept, everything else a browser could act on is only letters:
 * an address typed into a notice is shown and never made a link (docs/schools-design.md §6.3).
 */
export const MAX_TITLE = 80;
export const MAX_BODY = 1200;
export const MAX_CLASSES = 200;

/** Control and direction-changing characters out. */
const plain = (raw: unknown) => (typeof raw === "string" ? raw : "").replace(/\r\n?/g, "\n").replace(/[^\S\n]/g, " ").replace(/(?!\n)[\p{Cc}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu, "");

export const tidyTitle = (raw: unknown): string => plain(raw).replace(/\s+/g, " ").trim();
/** Ends of lines trimmed, and never more than one empty line together. */
export const tidyBody = (raw: unknown): string =>
  plain(raw)
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

export interface NoticeErrors {
  title?: string;
  body?: string;
  classes?: string;
}

/** Expects tidied words. */
export function wordErrors({ title, body }: { title: string; body: string }): NoticeErrors {
  const errors: NoticeErrors = {};
  if (title.length < 3) errors.title = "Give it a title, so people know what it's about.";
  else if (title.length > MAX_TITLE) errors.title = `Make the title ${plural(title.length - MAX_TITLE, "character")} shorter.`;
  if (body.length < 3) errors.body = "Write what you want to tell them.";
  else if (body.length > MAX_BODY) errors.body = `Make it ${plural(body.length - MAX_BODY, "character")} shorter. ${MAX_BODY} is the most.`;
  return errors;
}
