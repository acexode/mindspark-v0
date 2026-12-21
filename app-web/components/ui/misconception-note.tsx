import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, Signpost } from "@phosphor-icons/react/dist/ssr";
import { MathText } from "@/components/ui/math-text";
import type { MisconceptionNote as Note } from "@/lib/content/misconception-note";

/**
 * Shown after a wrong answer whose option maps to a known misconception: what the slip is, in the student's own
 * terms, and the lesson that puts it right. Calm on purpose: the verdict above already said it was wrong.
 * The note arrives from the server with the graded answer; nothing here is known before the student answers.
 */
export function MisconceptionNote({ note }: { note: Note }) {
  return (
    <aside className="mc-note" aria-labelledby={`mc-${note.id}`}>
      <span className="mc-note__mark" aria-hidden>
        <Signpost size={18} weight="duotone" />
      </span>
      <div className="mc-note__body">
        <p className="mc-note__eyebrow">A common mix-up</p>
        <p className="mc-note__name" id={`mc-${note.id}`}>
          {note.name}
        </p>
        <p className="mc-note__text">
          <MathText text={note.explanation} />
        </p>
        {note.remedies.length > 0 && (
          <ul className="mc-note__links" aria-label="Lessons that help">
            {note.remedies.map((remedy) => (
              <li key={remedy.href}>
                <Link href={remedy.href as Route} className="mc-note__link">
                  <span>Revisit {remedy.title}</span>
                  <ArrowRight size={14} weight="bold" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
