import { CheckCircle, Circle, CircleHalf, WarningCircle } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { PointView } from "@/lib/domain/teach-back/view";

const STATUS_WORD = { covered: "Explained", partly: "Partly explained", missing: "Not yet" } as const;

interface KeyPointListProps {
  /** Null before the first explanation: the points stay hidden so they do not become a list to copy. */
  points: PointView[] | null;
  total: number;
  /** Key points with a wrong statement attached. */
  flagged?: ReadonlySet<string>;
  /** The point the follow-up question is about. */
  askingAbout?: string;
}

export function KeyPointList({ points, total, flagged, askingAbout }: KeyPointListProps) {
  if (!points) {
    return (
      <ol className="tb-points is-hidden" aria-label="Key points">
        {Array.from({ length: total }, (_, i) => (
          <li key={i} className="tb-point">
            <span className="tb-point__icon" aria-hidden>
              <Circle size={20} />
            </span>
            <span className="tb-point__text">
              <span className="tb-point__ghost" aria-hidden />
              <span className="sr-only">Key point {i + 1}, shown after you explain</span>
            </span>
          </li>
        ))}
      </ol>
    );
  }

  return (
    <ol className="tb-points" aria-label="Key points">
      {points.map((point) => {
        const wrong = flagged?.has(point.id);
        return (
          <li key={point.id} className={`tb-point is-${point.status}${point.id === askingAbout ? " is-asking" : ""}`}>
            <span className="tb-point__icon" aria-hidden>
              {point.status === "covered" ? (
                <CheckCircle size={20} weight="fill" />
              ) : point.status === "partly" ? (
                <CircleHalf size={20} weight="fill" />
              ) : (
                <Circle size={20} />
              )}
            </span>
            <span className="tb-point__text">
              <MathText text={point.text} />
              <span className="tb-point__meta">
                <span className="sr-only">{STATUS_WORD[point.status]}. </span>
                {wrong && (
                  <span className="tb-point__flag">
                    <WarningCircle size={14} weight="bold" aria-hidden /> Check this one
                  </span>
                )}
                {point.id === askingAbout && <span className="tb-point__asking">Asked about below</span>}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
