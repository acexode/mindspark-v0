import Link from "next/link";
import type { Route } from "next";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import type { Subject } from "@/lib/content/schema";
import type { PlacementOfferView, PlacementResultView, PlacementTopicView } from "@/lib/server/placement/service";
import { startFromBeginningAndOpen } from "../server/actions";
import { StopList, TopicTrack } from "./topic-track";

const OPENING = {
  ahead: "You know the earlier work well, so you go straight to what is new.",
  partway: "Some of this you already know, so you join part-way along.",
  beginning: "You start at the first lesson, with everything still to come.",
} as const;

/** Where the student starts. Leads with the one lesson to open, on a line they can see themselves standing on. */
export function PlacementResult({ subject, slug, result, other }: { subject: Subject; slug: string; result: PlacementResultView; other: PlacementOfferView | null }) {
  const { first } = result;
  const here = first ? result.topics.find((t) => t.name === first.topicName) : undefined;

  return (
    <section className="page pl-page pl-result">
      <div className="pl-hero">
        <div className="pl-hero__words">
          <p className="pl-hero__subject">{subject.name}</p>
          <h1>
            {first ? (
              <>
                You start at <em>{first.name}</em>
              </>
            ) : (
              "You are past everything we asked about"
            )}
          </h1>
          <p className="pl-hero__opening">{OPENING[result.tone]}</p>
          {first && result.tone !== "beginning" && <p className="pl-hero__why">{first.reason}</p>}
          <div className="pl-actions">
            <Link className="primary-action" href={(first?.href ?? `/practice/${slug}`) as Route}>
              {first ? "Open this lesson" : "Practise the whole subject"} <ArrowRight size={16} weight="bold" aria-hidden />
            </Link>
            <Link className="pl-quiet" href={`/library/${slug}` as Route}>
              See the whole subject
            </Link>
          </div>
        </div>
        {here && <StopList topic={here} />}
      </div>

      <section className="pl-topics" aria-labelledby="pl-topics-title">
        <h2 id="pl-topics-title">Where you start in each topic</h2>
        <ol>
          {result.topics.map((topic) => (
            <TopicRow key={topic.id} topic={topic} />
          ))}
        </ol>
      </section>

      <footer className="pl-after">
        <p>
          This is a place to start, not a mark. Lessons marked “Placed past” stay open, and they do not count as studied until you
          study them.
          {result.planTomorrow && " Today’s plan stays as it is. From tomorrow it follows your new start."}
        </p>
        <div className="pl-actions">
          {other && (
            <Link className="secondary-action" href={`/placement/${other.slug}` as Route}>
              Find my place in {other.name}
            </Link>
          )}
          <Link className="pl-quiet" href={`/placement/${slug}?again=1` as Route}>
            Answer new questions
          </Link>
          {result.tone !== "beginning" && (
            <form action={startFromBeginningAndOpen.bind(null, subject.id)}>
              <button type="submit" className="pl-quiet">
                Start from the beginning instead
              </button>
            </form>
          )}
        </div>
      </footer>
    </section>
  );
}

function TopicRow({ topic }: { topic: PlacementTopicView }) {
  return (
    <li className={topic.open ? "" : "is-later"}>
      <div className="pl-topic__name">
        <h3>{topic.name}</h3>
        <TopicTrack topic={topic} />
      </div>
      <div className="pl-topic__start">
        <p>
          {topic.startName === null ? (
            <strong>Nothing to catch up on</strong>
          ) : topic.open && topic.startHref ? (
            <Link href={topic.startHref as Route}>{topic.startName}</Link>
          ) : (
            <strong>{topic.startName}</strong>
          )}
          {!topic.open && <span className="pl-later">Opens later</span>}
        </p>
        <small>{topic.reason}</small>
      </div>
    </li>
  );
}
