import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, CaretRight } from "@phosphor-icons/react/dist/ssr";
import { suggestionHeadline } from "@/lib/domain/knowledge-graph/root-causes";
import type { RootCauseSuggestion } from "@/lib/server/knowledge-graph/service";
import { HomeAlsoLine, type HomeAlso } from "@/features/home/components/home-also";

/**
 * One root-cause suggestion: what to go back to, why (the reason the search gave), the chain from it to the
 * subtopic that is stuck, and the way in. Used on Why am I stuck? and on Home.
 */
export function RootCauseCard({
  cause,
  kicker,
  chain,
  primary = true,
  also,
}: {
  cause: RootCauseSuggestion;
  kicker: string;
  /** Names from the cause to the target, each with its score (null when not started). */
  chain: { name: string; score: number | null }[];
  primary?: boolean;
  /** Home: one quiet line about the card that was not shown. */
  also?: HomeAlso;
}) {
  const action = cause.links.learnHref ?? cause.links.practiceHref;
  return (
    <article className={`root-card ${primary ? "is-primary" : ""}`}>
      <p className="card-kicker">{kicker}</p>
      <h2>{suggestionHeadline(cause, cause.targetName, cause.name)}</h2>
      <p className="root-card__why">{cause.reason}</p>

      <ol className="root-chain" aria-label="How they connect">
        {chain.map((step, i) => (
          <li key={i} className={i === 0 ? "is-cause" : i === chain.length - 1 ? "is-target" : undefined}>
            {i > 0 && <CaretRight className="root-chain__arrow" size={14} weight="bold" aria-hidden />}
            <span className="root-chain__step">
              <span>{step.name}</span>
              <small>{step.score === null ? "not started" : `${step.score}%`}</small>
            </span>
          </li>
        ))}
      </ol>

      <div className="root-card__actions">
        {cause.links.learnHref && (
          <Link className={primary ? "primary-action" : "secondary-action"} href={cause.links.learnHref as Route}>
            {cause.kind === "untested" ? "Open the lesson" : "Revisit the lesson"}
          </Link>
        )}
        {cause.links.practiceHref && (
          <Link className="secondary-action" href={cause.links.practiceHref as Route}>
            Practise {cause.name}
          </Link>
        )}
        {!action && (
          <Link className="secondary-action" href={cause.links.topicHref as Route}>
            Go to the topic
          </Link>
        )}
        <Link className="root-card__map" href={cause.links.mapHref as Route}>
          See it on the map <ArrowRight size={14} weight="bold" aria-hidden />
        </Link>
      </div>
      {also && <HomeAlsoLine also={also} />}
    </article>
  );
}
