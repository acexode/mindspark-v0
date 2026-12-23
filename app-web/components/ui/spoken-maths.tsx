import { textToSpeech } from "@/lib/domain/read-aloud/text";
import { MathText } from "./math-text";

/**
 * Question and option text for eyes and ears. A drawn formula is hidden from screen readers, so an option that is only
 * maths would have no name at all; here the same words the lesson reader speaks are given instead ("x squared plus 1").
 * Text without maths is left as it is.
 */
export function SpokenMaths({ text }: { text: string }) {
  if (!/\$|\\\(|\\\[/.test(text)) return <MathText text={text} />;
  return (
    <>
      <span aria-hidden="true">
        <MathText text={text} />
      </span>
      <span className="sr-only">{textToSpeech(text)}</span>
    </>
  );
}
