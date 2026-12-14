import { MathText } from "@/components/ui/math-text";
import type { Passage } from "@/lib/content/schema";

const KIND_LABEL: Record<Passage["kind"], string> = {
  comprehension: "Comprehension passage",
  cloze: "Cloze passage",
  "reading-text": "Reading text",
};

/**
 * The passage a question is about, beside it. Uses the UTME passage and gap styles so both read the
 * same; the gap the stem names ("…fills gap 3.") is marked.
 */
export function PassagePanel({ passage, stem }: { passage: Passage; stem: string }) {
  const match = passage.kind === "cloze" ? /\bgap (\d+)\b/i.exec(stem) : null;
  const currentGap = match ? Number(match[1]) : null;
  return (
    <article className="qv-passage" aria-label={passage.title}>
      <span className="qv-passage__kind">{KIND_LABEL[passage.kind]}</span>
      <h3>{passage.title}</h3>
      <div className="qv-passage__text">
        {passage.text.split(/\n{2,}/).map((paragraph, i) => (
          <p key={i}>
            {paragraph.split(/__(\d+)__/).map((part, j) => {
              if (j % 2 === 0) return part ? <MathText key={j} text={part} /> : null;
              const n = Number(part);
              return (
                <span key={j} className="qv-gap" data-current={n === currentGap || undefined} aria-label={`gap ${n}`}>
                  {n}
                </span>
              );
            })}
          </p>
        ))}
      </div>
    </article>
  );
}
