import Link from "next/link";
import type { Route } from "next";
import type { MasteryRecord } from "@/lib/domain/mastery/mastery";
import { CheckCircle, Footprints, Lifebuoy, SealCheck } from "@phosphor-icons/react/dist/ssr";
import { MasteryBadge } from "@/components/ui/mastery-badge";

export interface LessonListItem {
  id: string;
  name: string;
  summary: string;
  objectives: { id: string; text: string }[];
  record: MasteryRecord;
  /** Lesson opened or practised: the student has been here. */
  reached: boolean;
  /** Before the student's starting point and never practised here. */
  placedPast?: boolean;
  learnHref: string | null;
  practiceHref: string | null;
  questionCount: number;
  /** "We suggest X first" — advisory, never a barrier. */
  suggestion: string | null;
  /** Teach Me Back, offered once the student has reached the lesson. */
  teachBack?: { href: string; best?: number; badge: boolean } | null;
  /** Worked examples for this subtopic: how many, the first one's walkthrough, and "1 of 2 walked through". */
  examples?: { count: number; href: string; walked?: string | null } | null;
  /** Why am I stuck? for a low-mastery subtopic. */
  stuckHref?: string | null;
}

/** A topic's units in order, numbered like a syllabus, ticked once the student has reached them. */
export function LessonList({ items }: { items: LessonListItem[] }) {
  return (
    <ol className="lesson-list">
      {items.map((item, index) => (
        <li key={item.id} className={`lesson-row ${item.reached ? "is-reached" : ""}`}>
          <span className="outline-number" aria-hidden>
            {item.reached ? "✓" : index + 1}
          </span>
          <div className="lesson-row-body">
            <h2>{item.name}</h2>
            <p>{item.summary}</p>
            <details className="objectives">
              <summary>{item.objectives.length} learning objectives</summary>
              <ul>
                {item.objectives.map((objective) => (
                  <li key={objective.id}>{objective.text}</li>
                ))}
              </ul>
            </details>
            {item.examples && (
              <Link className="lesson-row-examples" href={item.examples.href as Route}>
                <Footprints size={16} weight="duotone" aria-hidden />
                {item.examples.count === 1 ? "1 worked example" : `${item.examples.count} worked examples`}
                {item.examples.walked && (
                  <span className="lesson-row-examples__done">
                    <CheckCircle size={14} weight="fill" aria-hidden /> {item.examples.walked}
                  </span>
                )}
              </Link>
            )}
            {item.suggestion && <p className="readiness-note">{item.suggestion}</p>}
          </div>
          <div className="lesson-row-side">
            {item.placedPast ? <span className="mastery-badge is-placed">Placed past</span> : <MasteryBadge state={item.record.state} score={item.record.score} />}
            <div className="lesson-row-actions">
              {item.learnHref ? (
                <Link className={item.reached || item.placedPast ? "secondary-action" : "primary-action"} href={item.learnHref as Route}>
                  {item.reached ? "Review" : "Learn"}
                </Link>
              ) : (
                <span className="action-disabled">Lesson coming soon</span>
              )}
              {item.practiceHref && (
                <Link className="secondary-action" href={item.practiceHref as Route}>
                  Practise ({item.questionCount})
                </Link>
              )}
            </div>
            {item.stuckHref && (
              <Link className="lesson-row-stuck" href={item.stuckHref as Route}>
                <Lifebuoy size={16} weight="duotone" aria-hidden />
                Why am I stuck?
              </Link>
            )}
            {item.teachBack && (
              <Link className="lesson-row-teach" href={item.teachBack.href as Route}>
                {item.teachBack.badge && <SealCheck size={16} weight="fill" aria-label="Teaching Mastery earned" />}
                Teach it back{item.teachBack.best !== undefined ? ` · best ${item.teachBack.best}%` : ""}
              </Link>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
