/** What the browser may send: a reference and the lines typed so far, checked before anything reads them. */
export const MAX_LINES = 30;
export const MAX_LINE_CHARS = 300;

export function parseLines(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length > MAX_LINES) return null;
  const lines: string[] = [];
  for (const line of raw) {
    if (typeof line !== "string" || line.length > MAX_LINE_CHARS) return null;
    lines.push(line);
  }
  return lines;
}

export function parseRef(raw: unknown): string | null {
  return typeof raw === "string" && /^(q|ex):[a-z0-9.-]{3,200}$/i.test(raw) ? raw : null;
}

/** A count from the browser (hints asked for, lines flagged), cleaned: whole, 0 to 50. */
export function cleanCount(raw: unknown): number {
  return typeof raw === "number" && Number.isFinite(raw) ? Math.max(0, Math.min(50, Math.floor(raw))) : 0;
}
