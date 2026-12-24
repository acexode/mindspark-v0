import { MathText } from "./math-text";

/**
 * Question and option text for eyes and ears. MathText now gives every formula its words, so this only keeps the name
 * the question screens use; new code can use MathText.
 */
export function SpokenMaths({ text }: { text: string }) {
  return <MathText text={text} />;
}
