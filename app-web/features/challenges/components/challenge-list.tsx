import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, Clock, Lightbulb, ListNumbers, PencilLine, Stack } from "@phosphor-icons/react/dist/ssr";

export interface ChallengeCardData {
  id: string;
  href: string;
  title: string;
  summary: string;
  minutes: number;
  classLevel: string;
  stageCount: number;
  subjects: Array<{ id: string; name: string; accent: string }>;
  /** Settled stages of the run in progress, or null when none is open. */
  inProgress: number | null;
  best: { percent: number } | null;
  /** University: a subject the student is enrolled on. */
  yourCourse: boolean;
}

interface Props {
  level: "sec" | "ug";
  cards: ChallengeCardData[];
}

/** The challenges for the student's level: what each mixes, how long it takes, and where they are with it. */
/** Subject chips on a card; a challenge drawing on more courses names the rest on hover. */
const MAX_CHIPS = 2;

export function ChallengeList({ level, cards }: Props) {
  return (
    <section className="page chl-list" aria-labelledby="chl-list-title">
      <header className="page-header chl-list__head">
        <div>
          <span className="eyebrow">{level === "sec" ? "Use what you know" : "Applied problems"}</span>
          <h1 id="chl-list-title">Challenges</h1>
          <p>
            {level === "sec"
              ? "Real problems from Nigerian homes, markets and streets, worked through in stages with the maths, science and economics you already know."
              : "Engineering and computing problems with a brief, a budget and real numbers, worked through in stages the way a project is."}
          </p>
        </div>
      </header>

      <ul className="chl-rules" aria-label="How challenges work">
        <li>
          <ListNumbers size={20} weight="duotone" aria-hidden />
          <span>
            <strong>Stages open in order.</strong> Each is marked as you go, with the worked solution after.
          </span>
        </li>
        <li>
          <Lightbulb size={20} weight="duotone" aria-hidden />
          <span>
            <strong>Hints never cost marks.</strong> <span className="chl-xp">Each one takes 4 XP off the run.</span>
            {level === "ug" && " Open one whenever you are stuck."}
          </span>
        </li>
        <li>
          <PencilLine size={20} weight="duotone" aria-hidden />
          <span>
            <strong>Explain your approach</strong> at the end, if you like. It is read like Teach Me Back.
          </span>
        </li>
      </ul>

      {cards.length === 0 ? (
        <p className="chl-empty">No challenges for your level yet. They are on the way.</p>
      ) : (
        <ul className="chl-grid">
          {cards.map((card) => (
            <li key={card.id}>
              <ChallengeCard card={card} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ChallengeCard({ card }: { card: ChallengeCardData }) {
  const state = card.inProgress !== null ? "active" : card.best ? "done" : "new";
  const filled = card.inProgress ?? (card.best ? card.stageCount : 0);
  return (
    <Link className="chl-card" href={card.href as Route} style={{ ["--accent" as string]: card.subjects[0]?.accent }}>
      <span className="chl-card__subjects">
        {card.subjects.slice(0, MAX_CHIPS).map((s) => (
          <span key={s.id} className="chl-subject" style={{ ["--dot" as string]: s.accent }}>
            {s.name}
          </span>
        ))}
        {card.subjects.length > MAX_CHIPS && (
          <span className="chl-subject chl-subject--more" title={card.subjects.slice(MAX_CHIPS).map((s) => s.name).join(", ")}>
            +{card.subjects.length - MAX_CHIPS} more
            <span className="sr-only">: {card.subjects.slice(MAX_CHIPS).map((s) => s.name).join(", ")}</span>
          </span>
        )}
        {card.yourCourse && <span className="chl-card__yours">Your courses</span>}
      </span>
      <span className="chl-card__title">{card.title}</span>
      <span className="chl-card__summary">{card.summary}</span>
      <span className="chl-card__meta">
        <span>
          <Clock size={15} aria-hidden /> About {card.minutes} min
        </span>
        <span>
          <Stack size={15} aria-hidden /> {card.stageCount} stages
        </span>
        <span>Suits {readableClass(card.classLevel)}</span>
      </span>
      <span className="chl-card__foot">
        <span className="chl-dots" aria-hidden>
          {Array.from({ length: card.stageCount }, (_, i) => (
            <span key={i} data-on={i < filled || undefined} />
          ))}
        </span>
        <span className="chl-card__status" data-state={state}>
          {state === "active" ? `In progress · ${card.inProgress} of ${card.stageCount}` : state === "done" ? `Best ${card.best?.percent}%` : "Start"}
          <ArrowRight size={15} aria-hidden />
        </span>
      </span>
    </Link>
  );
}

export function readableClass(classLevel: string): string {
  return classLevel.startsWith("Year") ? `Year ${classLevel.slice(4)}` : classLevel;
}
