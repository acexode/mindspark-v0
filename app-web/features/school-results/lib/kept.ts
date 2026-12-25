import type { Kept } from "./marks-desk";

/**
 * Unsent marks kept on this computer until the school has them. Ids and marks only, never a name. The key holds who typed
 * them, so on a shared computer nobody's marks are sent in somebody else's name.
 */
export const keptKey = (staffId: string, sheetId: string, subjectKey: string) => `mindspark-marks:${staffId}:${sheetId}:${subjectKey}`;

export function readKept(key: string): Kept {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "{}");
    return value && typeof value === "object" ? (value as Kept) : {};
  } catch {
    return {};
  }
}

export function writeKept(key: string, kept: Kept): void {
  try {
    if (Object.keys(kept).length > 0) window.localStorage.setItem(key, JSON.stringify(kept));
    else window.localStorage.removeItem(key);
  } catch {
    // Storage is full or switched off: the page itself still holds them, and warns before it is closed.
  }
}
