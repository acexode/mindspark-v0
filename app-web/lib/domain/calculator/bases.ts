import { CalcError } from "./types";

/** Whole-number sums in any base from 2 to 16. Tokens are single digits (0 to 9, A to F) and signs. */
export const COMMON_BASES = [2, 8, 10, 16] as const;
export const BASES = Array.from({ length: 15 }, (_, i) => i + 2);
export const DIGITS = "0123456789ABCDEF";
const SIGNS = new Set(["+", "−", "×", "÷", "mod", "and", "or", "xor"]);
const MAX = 64;

export interface BaseSum {
  tokens: string[];
  base: number;
  /** = was pressed: a digit starts again, a sign carries on. */
  done: boolean;
}
export const BASE_START: BaseSum = { tokens: [], base: 2, done: false };

export const inBase = (n: bigint, base: number): string => (n < BigInt(0) ? `−${(-n).toString(base)}` : n.toString(base)).toUpperCase();
export const isDigitIn = (d: string, base: number) => DIGITS.indexOf(d) >= 0 && DIGITS.indexOf(d) < base;
export const subscript = (base: number) => String(base).replace(/\d/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[Number(d)]!);

function valueOf(digits: string, base: number): bigint {
  return [...digits].reduce((sum, d) => sum * BigInt(base) + BigInt(DIGITS.indexOf(d)), BigInt(0));
}
/** Digits joined into numbers: 1 0 + 1 is "10", "+", "1". */
function pieces(tokens: string[]): string[] {
  const out: string[] = [];
  for (const t of tokens) {
    const last = out[out.length - 1];
    if (!SIGNS.has(t) && last !== undefined && !SIGNS.has(last)) out[out.length - 1] = last + t;
    else out.push(t);
  }
  return out;
}

export interface BaseAnswer {
  value: bigint;
  /** What is left over, when the sum is one division. */
  remainder: bigint | null;
}

export function workOut({ tokens, base }: BaseSum): BaseAnswer {
  const parts = pieces(tokens);
  if (!parts.length) throw new CalcError("Type a number first.", true);
  let at = 0;
  let remainder: bigint | null = null;
  const number = (): bigint => {
    if (parts[at] === "−") {
      at += 1;
      return -number();
    }
    const p = parts[at];
    if (p === undefined) throw new CalcError(`Something is missing after ${parts[at - 1]}.`, true);
    if (SIGNS.has(p)) throw new CalcError(`Something is missing before ${p}.`);
    at += 1;
    return valueOf(p, base);
  };
  const product = (): bigint => {
    let v = number();
    while (parts[at] === "×" || parts[at] === "÷" || parts[at] === "mod") {
      const sign = parts[at];
      at += 1;
      const by = number();
      if (sign === "×") v *= by;
      else {
        if (by === BigInt(0)) throw new CalcError("You can't divide by 0.");
        const left = v % by;
        if (sign === "mod") {
          v = left;
          continue;
        }
        if (left !== BigInt(0)) {
          if (parts.length !== 3) throw new CalcError("That does not divide exactly. Work out the division on its own.");
          remainder = left;
        }
        v /= by;
      }
    }
    return v;
  };
  const sum = (): bigint => {
    let v = product();
    while (parts[at] === "+" || parts[at] === "−") {
      const add = parts[at] === "+";
      at += 1;
      const right = product();
      v = add ? v + right : v - right;
    }
    return v;
  };
  // Bit by bit: and comes before xor, and xor before or, as in every programming language.
  const joined = (sign: string, inner: () => bigint, join: (a: bigint, b: bigint) => bigint) => () => {
    let v = inner();
    while (parts[at] === sign) {
      at += 1;
      v = join(v, inner());
    }
    return v;
  };
  const and = joined("and", sum, (a, b) => a & b);
  const xor = joined("xor", and, (a, b) => a ^ b);
  const or = joined("or", xor, (a, b) => a | b);
  return { value: or(), remainder };
}

const answerOf = (state: BaseSum): bigint | null => {
  try {
    return workOut(state).value;
  } catch {
    return null;
  }
};

export type BaseKey = string | "back" | "clear" | "equals";
export function pressBase(state: BaseSum, key: BaseKey): BaseSum {
  const { tokens, base, done } = state;
  if (key === "clear") return { ...state, tokens: [], done: false };
  if (key === "back") return { ...state, tokens: tokens.slice(0, -1), done: false };
  if (key === "equals") return answerOf(state) === null ? state : { ...state, done: true };
  if (SIGNS.has(key)) {
    const answer = done ? answerOf(state) : null;
    let kept = answer === null ? tokens : [...inBase(answer, base)];
    if (!kept.length && key !== "−") return state;
    while (SIGNS.has(kept[kept.length - 1] ?? "") && !(key === "−" && ["×", "÷"].includes(kept[kept.length - 1]!))) kept = kept.slice(0, -1);
    return { ...state, tokens: [...kept, key], done: false };
  }
  if (!isDigitIn(key, base) || (!done && tokens.length >= MAX)) return state;
  return { ...state, tokens: done ? [key] : [...tokens, key], done: false };
}

/** Changes the base worked in. The numbers on the line are written again in it, so their value stays. */
export function changeBase(state: BaseSum, base: number): BaseSum {
  const tokens = pieces(state.tokens).flatMap((p) => (SIGNS.has(p) ? [p] : [...inBase(valueOf(p, state.base), base)]));
  return { ...state, tokens, base };
}
