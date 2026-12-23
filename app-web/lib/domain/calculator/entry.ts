import * as X from "./exact";
import type { Value } from "./types";

/** One plain number being typed, for the modes that take numbers and not sums. */
export type EntryKey = string | "back" | "clear" | "negate";
const MAX_DIGITS = 15;

export function pressEntry(text: string, key: EntryKey): string {
  if (key === "clear") return "";
  if (key === "back") return text === "-" ? "" : text.slice(0, -1);
  if (key === "negate") return text.startsWith("-") ? text.slice(1) : `-${text}`;
  if (key === ".") return text.includes(".") ? text : `${/\d/.test(text) ? text : `${text}0`}.`;
  if (!/^\d$/.test(key) || text.replace(/\D/g, "").length >= MAX_DIGITS) return text;
  return /^-?0$/.test(text) ? text.replace("0", key) : text + key;
}

export function entryValue(text: string): Value | null {
  if (!/\d/.test(text)) return null;
  const size = text.replace("-", "").replace(/\.$/, "");
  const x = X.fromDecimal(size);
  return text.startsWith("-") && Number(size) !== 0 ? { n: -Number(size), x: x && X.neg(x) } : { n: Number(size), x };
}

/** As it is written: commas, and a real minus sign. */
export function showEntry(text: string): string {
  const [whole = "", part] = text.replace("-", "").split(".");
  return `${text.startsWith("-") ? "−" : ""}${whole.replace(/\B(?=(\d{3})+$)/g, ",")}${part === undefined ? "" : `.${part}`}`;
}
