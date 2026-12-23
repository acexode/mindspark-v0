import { hasWorking } from "@/lib/domain/board/sketchable";

/**
 * Whether to offer the calculator on a question: something to work out in the question itself, or numbers to choose
 * between. Decided from the words, so it holds for any subject and for homework nobody has seen before.
 */
export interface Calculable {
  stem: string;
  options?: ReadonlyArray<{ text: string }>;
  passageId?: string;
}

const FUNCTIONS = /\\?\b(sin|cos|tan|sine|cosine|tangent|log|logarithm|square root|cube root|per ?cent|percentage|ratio|average|mean|median|probability|standard deviation|interest|profit|loss|discount|velocity|speed|acceleration|density|molar|moles?|concentration|voltage|current|resistance|how (many|much)|what is the (value|sum|total|cost|area|volume|length|height|distance|mass|weight))\b|%|₦/i;
/** A quantity, not a year or a chemical formula: 25, 3.5 cm, ₦400, $\frac{1}{2}$. */
const QUANTITY = /(?<![A-Za-z₀-₉_{\d])(?!(1[5-9]|20)\d\d\b)\d|\\frac|\\sqrt|[√π½¼¾]/;

export function calculatorHelps({ stem, options = [], passageId }: Calculable): boolean {
  if (passageId) return false;
  const quantities = options.filter((o) => QUANTITY.test(o.text)).length;
  return hasWorking(stem) || quantities >= 2 || (FUNCTIONS.test(stem) && QUANTITY.test(stem));
}
