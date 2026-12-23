/** Orders to work something out, and signs that only ever mean a calculation. */
const WORK = /\b(calculate|evaluate|simplify|factori[sz]e|solve(?! the problem)|differentiate|integrate|find the (value|sum|area|volume|length|size|distance|product))\b|[∫√∑]/i;

/** `$…$` with something to work with in it, not just the name of a point. */
const MATHS = /\$[^$]*(\d|\\frac|\\sqrt|[=<>+^]|\\times|\\int|\\sum|\\le|\\ge)[^$]*\$/;

const NOT_QUANTITIES = /\b(1[5-9]|20)\d\d\b|\b\d{1,2}(: ?\d\d)? ?[ap]\.?m\b|\b\d{1,2}: ?\d\d\b|\b[Cc]hapters? \d+( (to|and) \d+)?|\b([Bb]ody|[Qq]uestions?) \d+( and \d+)?|(?<=[.:,] )\d (?=[A-Z_])/g;

/** Two or more quantities: "a car travels 60 km in 2 hours". Years, times of day, chapters and numbered lists are not. */
function hasFigures(stem: string): boolean {
  const numbers = stem.replace(NOT_QUANTITIES, " ").match(/(?<![\w.])\d+(?:[.,]\d+)*(?!\w*\))/g) ?? [];
  return numbers.length >= 2;
}

/** Something to work out: a formula, an order to calculate, or two quantities. */
export const hasWorking = (stem: string): boolean => MATHS.test(stem) || WORK.test(stem) || hasFigures(stem);
