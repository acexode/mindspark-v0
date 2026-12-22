import { ArrowBendDownRight, BookmarkSimple } from "@phosphor-icons/react";
import type { CiteView } from "@/lib/domain/viva/view";

/** Where a question comes from: the section of the source, with the words it is about, or the student's own answer. */
export function Cite({ cite, compact = false }: { cite: CiteView; compact?: boolean }) {
  const fromAnswer = cite.answerOf !== undefined;
  return (
    <figure className={`viva-cite${compact ? " viva-cite--compact" : ""}`} data-from={fromAnswer ? "answer" : "source"}>
      <figcaption className="viva-cite__label">
        {fromAnswer ? <ArrowBendDownRight size={14} aria-hidden /> : <BookmarkSimple size={14} aria-hidden />}
        <span>
          {fromAnswer ? "On " : "From "}
          <strong>{fromAnswer ? cite.label.replace(/^Your/, "your") : cite.label}</strong>
        </span>
      </figcaption>
      {cite.quote && !compact && <blockquote className="viva-cite__quote">{cite.quote}</blockquote>}
    </figure>
  );
}
