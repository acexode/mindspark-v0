import type { Exact } from "./exact";

export type AngleMode = "deg" | "rad";

/** A number, with its exact value when there is one. */
export interface Value {
  n: number;
  x: Exact | null;
}

/** An answer put back into a sum: it keeps its full value, however it is shown. */
export interface Stored {
  label: string;
  value: Value;
}

/** One thing on the line: a digit, a sign, a function's name, or an earlier answer. */
export type Token = string | Stored;

/** Something worth telling the student about a sum that does work. */
export type Hint = "looks-like-degrees" | "looks-like-radians" | "percent-of" | "function-stops-early";

/** A sum that cannot be worked out. `unfinished` is still being typed: it is not a mistake yet. */
export class CalcError extends Error {
  constructor(
    message: string,
    readonly unfinished = false,
  ) {
    super(message);
  }
}

export interface Answer {
  value: Value;
  hints: Hint[];
  /** The whole line is an inverse sine, cosine or tangent in degrees, so the answer is an angle. */
  angle: boolean;
}
