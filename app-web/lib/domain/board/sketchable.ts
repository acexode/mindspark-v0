/**
 * Whether "Sketch it" is worth offering on a question: something to work out, or something with a shape. Decided from
 * the question's own words, so it holds for any subject and for homework nobody has seen before. A vocabulary or
 * recall question gets no button.
 */
export interface Sketchable {
  stem: string;
  /** A figure: there is something to copy and add to. */
  media?: unknown;
  /** About a passage: the work is reading. */
  passageId?: string;
}

/** Things with a shape, and orders to draw one. Whole words only. */
const SHAPES =
  /\b(sketch(es|ed)?|diagrams?|graphs?|plot(s|ted)?|axis|axes|triangles?|quadrilaterals?|rectangles?|rectangular|parallelograms?|trapezi(um|a)|rhombus|polygons?|pentagons?|hexagons?|circles?|semicircles?|chords?|tangents?|sectors? of|arcs?|angles?|parallel lines|perpendicular|bisect(s|or|ors|ing)?|loc(us|i)|bearings?|vectors|(unit|position|displacement|velocity|resultant) vector|forces? acting|gradient|parabola|venn|circuits?|resistors?|in series|lens(es)?|mirrors?|prism|refract(ed|ion)|inclined plane|pulleys?|beams?|free[- ]body|projectile|histogram|pie chart|ogive|number line|(demand|supply|cost|utility|indifference|possibility|frequency|cooling|growth) curves?)\b/i;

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

export function sketchHelps(question: Sketchable): boolean {
  if (question.passageId) return false;
  return Boolean(question.media) || SHAPES.test(question.stem) || hasWorking(question.stem);
}
