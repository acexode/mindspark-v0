import { FlagPennant } from "@phosphor-icons/react/dist/ssr";
import type { PlacementTopicView } from "@/lib/server/placement/service";

/** A topic as a line of stops with the student's flag on it. The names are in the text beside it. */
export function TopicTrack({ topic }: { topic: PlacementTopicView }) {
  const total = topic.stops.length;
  return (
    <div className="pl-track">
      <span className="sr-only">
        {topic.start === 0
          ? `${total} lessons, starting at the first`
          : topic.start >= total
            ? `All ${total} lessons placed past`
            : `Starting at lesson ${topic.start + 1} of ${total}`}
      </span>
      <ol aria-hidden>
        {topic.stops.map((stop, i) => (
          <li key={stop.id} className={stateOf(i, topic.start)}>
            {i === topic.start && <FlagPennant size={14} weight="fill" />}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Stops shown either side of the start, so a long topic still fits beside the heading. */
const BEFORE = 2;
const AFTER = 2;

/** The first topic's line, with names: what is behind the student, where they stand, what comes next. */
export function StopList({ topic }: { topic: PlacementTopicView }) {
  const from = Math.max(0, topic.start - BEFORE);
  const to = Math.min(topic.stops.length, topic.start + AFTER + 1);
  const earlier = from;
  const later = topic.stops.length - to;
  return (
    <div className="pl-stops">
      <h2>{topic.name}</h2>
      <ol>
        {earlier > 0 && <li className="is-past is-more">{earlier} more before this</li>}
        {topic.stops.slice(from, to).map((stop, i) => {
          const at = from + i;
          return (
            <li key={stop.id} className={stateOf(at, topic.start)} aria-current={at === topic.start ? "step" : undefined}>
              {at === topic.start && (
                <span className="pl-stops__flag" aria-hidden>
                  <FlagPennant size={18} weight="fill" />
                </span>
              )}
              <span>
                {stop.name}
                {at === topic.start && <small>You start here</small>}
                {at < topic.start && <small>Placed past</small>}
              </span>
            </li>
          );
        })}
        {later > 0 && <li className="is-ahead is-more">{later} more after this</li>}
      </ol>
    </div>
  );
}

const stateOf = (at: number, start: number) => (at < start ? "is-past" : at === start ? "is-start" : "is-ahead");
