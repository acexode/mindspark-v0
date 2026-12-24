import type { Rounding } from "./format";
import { int, minus, plus } from "./operate";
import { read } from "./read";
import { RELATIONS } from "./rule";
import type { AngleMode, Stored, Token, Value } from "./types";

/** One finished sum on the paper roll. It keeps the angle setting it was worked out in. */
export interface Line {
  id: number;
  tokens: Token[];
  value: Value;
  mode: AngleMode;
  angle: boolean;
}

export interface Calculator {
  tokens: Token[];
  /** Where the next key goes: before `tokens[cursor]`. */
  cursor: number;
  /** = was pressed and nothing typed since: the next key starts a new sum, or carries on from the answer. */
  done: boolean;
  mode: AngleMode;
  rounding: Rounding;
  history: Line[];
  /** What M+ and MS put by, for MR to bring back. */
  memory: Value | null;
  /** Why the last = gave no answer. */
  message: string | null;
}

/** Clear, recall, add, take away, store. */
export type MemoryKey = "MC" | "MR" | "M+" | "M−" | "MS";

export type Action =
  | { do: "type"; tokens: Token[] }
  | { do: "equals" }
  | { do: "back" }
  | { do: "clear" }
  | { do: "move"; to: number | "left" | "right" }
  | { do: "answer" }
  | { do: "negate" }
  | { do: "memory"; key: MemoryKey }
  | { do: "use"; line: Line }
  | { do: "edit"; line: Line }
  | { do: "forget" }
  | { do: "mode"; mode: AngleMode }
  | { do: "round"; rounding: Rounding };

export const START: Calculator = { tokens: [], cursor: 0, done: false, mode: "deg", rounding: "full", history: [], memory: null, message: null };

const MAX_TOKENS = 120;
const MAX_LINES = 50;
const SIGNS = ["+", "−", "×", "÷"];
/** Keys that need something before them. After = they carry on from the answer. */
const CARRIES_ON = new Set([...SIGNS, "^", "root", "C", "P", "²", "³", "⁻¹", "!", "%"]);

const last = (state: Calculator): Line | undefined => state.history[state.history.length - 1];
const stored = (line: Line): Stored => ({ label: "Ans", value: line.value });
const endsValue = (t: Token | undefined) => t !== undefined && (typeof t === "object" || /^[\d.)πexy²³!%]$|^⁻¹$|^ten$/.test(t));
const isDigit = (t: Token | undefined) => typeof t === "string" && /^[\d.]$/.test(t);

function insert(state: Calculator, added: Token[]): Calculator {
  let { tokens, cursor } = state;
  if (state.done) {
    const answer = last(state);
    const carries = typeof added[0] === "string" && CARRIES_ON.has(added[0]);
    tokens = carries && answer ? [stored(answer)] : [];
    cursor = tokens.length;
  }
  let before = tokens.slice(0, cursor);
  const first = added[0];
  if (typeof first === "string" && SIGNS.includes(first)) {
    // A second sign takes the first one's place, but a minus after × or ÷ is a negative number.
    const asMinus = first === "−" && ["×", "÷"].includes(String(before[before.length - 1]));
    while (!asMinus && before.length && typeof before[before.length - 1] === "string" && SIGNS.includes(before[before.length - 1] as string)) before = before.slice(0, -1);
  }
  if (typeof first === "string" && RELATIONS.includes(first)) {
    const sign = before[before.length - 1];
    // < and then = is ≤. Any other sign takes the place of the one before it, and one typed first is about y.
    if (first === "=" && (sign === "<" || sign === ">")) added = [sign === "<" ? "≤" : "≥"];
    if (typeof sign === "string" && RELATIONS.includes(sign)) before = before.slice(0, -1);
    else if (!before.length) before = ["y"];
  }
  const previous = before[before.length - 1];
  // An answer or a 10 beside a digit would run together: 5 and Ans is 5 × Ans.
  const runsTogether = (endsValue(previous) && (typeof first === "object" || first === "ten")) || ((typeof previous === "object" || previous === "x" || previous === "y") && isDigit(first));
  if (runsTogether) before = [...before, "×"];
  const next = [...before, ...added, ...tokens.slice(cursor)];
  if (next.length > MAX_TOKENS) return { ...state, message: "That is as long as a sum can be here." };
  return { ...state, tokens: next, cursor: before.length + added.length, done: false, message: null };
}

/** Where the last number, name or bracket before `end` starts. */
function startOfLast(tokens: Token[], end: number): number {
  let i = end;
  while (i > 0 && typeof tokens[i - 1] === "string" && /^([²³!%]|⁻¹)$/.test(tokens[i - 1] as string)) i -= 1;
  if (tokens[i - 1] === ")") {
    let depth = 0;
    do {
      i -= 1;
      depth += tokens[i] === ")" ? 1 : tokens[i] === "(" ? -1 : 0;
    } while (i > 0 && depth > 0);
    return i;
  }
  if (!isDigit(tokens[i - 1])) return endsValue(tokens[i - 1]) ? i - 1 : i;
  while (isDigit(tokens[i - 1])) i -= 1;
  return i;
}

/** ± turns the number just typed into its negative, and back. */
function negate(state: Calculator): Calculator {
  const answer = state.done ? last(state) : undefined;
  const tokens = answer ? [stored(answer)] : state.tokens;
  const cursor = answer ? 1 : state.cursor;
  const start = startOfLast(tokens, cursor);
  const isSign = tokens[start - 1] === "−" && !endsValue(tokens[start - 2]);
  const next = isSign ? [...tokens.slice(0, start - 1), ...tokens.slice(start)] : [...tokens.slice(0, start), "−", ...tokens.slice(start)];
  return { ...state, tokens: next, cursor: cursor + (isSign ? -1 : 1), done: false, message: null };
}

function remember(state: Calculator, key: MemoryKey): Calculator {
  if (key === "MC") return { ...state, memory: null };
  if (key === "MR") return state.memory ? insert(state, [{ label: "M", value: state.memory }]) : state;
  const answer = read(state.tokens, state.mode).answer?.value;
  if (!answer) return { ...state, message: "Work out a sum first, then keep its answer." };
  const was = state.memory ?? int(0);
  return { ...state, memory: key === "MS" ? answer : key === "M+" ? plus(was, answer) : minus(was, answer), message: null };
}

export function press(state: Calculator, action: Action): Calculator {
  switch (action.do) {
    case "type":
      return insert(state, action.tokens);
    case "back": {
      if (state.done) return { ...state, done: false, cursor: state.tokens.length, message: null };
      if (!state.cursor) return state;
      return { ...state, tokens: state.tokens.filter((_, i) => i !== state.cursor - 1), cursor: state.cursor - 1, message: null };
    }
    case "clear":
      return { ...state, tokens: [], cursor: 0, done: false, message: null };
    case "move": {
      const to = action.to === "left" ? state.cursor - 1 : action.to === "right" ? state.cursor + 1 : action.to;
      return { ...state, cursor: Math.min(Math.max(to, 0), state.tokens.length), done: false };
    }
    case "equals": {
      if (!state.tokens.length || state.done) return state;
      const reading = read(state.tokens, state.mode);
      if (!reading.answer) return { ...state, message: reading.error?.message ?? "That sum can't be worked out." };
      const line: Line = { id: (last(state)?.id ?? 0) + 1, tokens: state.tokens, value: reading.answer.value, mode: state.mode, angle: reading.answer.angle };
      return { ...state, history: [...state.history, line].slice(-MAX_LINES), cursor: state.tokens.length, done: true, message: null };
    }
    case "answer": {
      const line = last(state);
      return line ? insert(state, [stored(line)]) : { ...state, message: "Ans is your last answer. Work out a sum first." };
    }
    case "negate":
      return negate(state);
    case "memory":
      return remember(state, action.key);
    case "use":
      return insert(state, [stored(action.line)]);
    case "edit":
      return { ...state, tokens: action.line.tokens, cursor: action.line.tokens.length, mode: action.line.mode, done: false, message: null };
    case "forget":
      return { ...state, history: [], done: false };
    case "mode":
      // The sum on show is worked out again in the new setting.
      return { ...state, mode: action.mode, done: false, message: null };
    case "round":
      return { ...state, rounding: action.rounding };
  }
}
