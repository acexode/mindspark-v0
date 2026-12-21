import type { PointStatus } from "@/lib/domain/teach-back/types";

interface CoverageRingProps {
  /** Per key point, in order. Absent before the student has explained anything. */
  statuses: PointStatus[] | null;
  /** How many key points there are to find. */
  total: number;
  coverage: number | null;
  size?: "lg" | "sm";
}

const R = 52;
const C = 2 * Math.PI * R;
const GAP = 5;

/**
 * Coverage as a ring of segments, one per key point: filled when explained, half-filled when partly, empty when
 * missing. The number in the middle is coverage, not a grade, and is said in words for screen readers.
 */
export function CoverageRing({ statuses, total, coverage, size = "lg" }: CoverageRingProps) {
  const count = Math.max(total, 1);
  const segment = C / count;
  const covered = statuses?.filter((s) => s === "covered").length ?? 0;
  const partly = statuses?.filter((s) => s === "partly").length ?? 0;
  const label =
    coverage === null
      ? `${total} key points to cover`
      : `Coverage ${coverage}%: ${covered} of ${total} key points explained${partly ? `, ${partly} partly` : ""}`;

  return (
    <div className={`tb-ring tb-ring--${size}${coverage === null ? " is-empty" : ""}`} role="img" aria-label={label}>
      <svg viewBox="0 0 120 120" aria-hidden focusable="false">
        {Array.from({ length: count }, (_, i) => {
          const status = statuses?.[i];
          const length = segment - GAP;
          const offset = -i * segment;
          return (
            <g key={i} transform="rotate(-90 60 60)">
              <circle className="tb-ring__track" cx="60" cy="60" r={R} strokeDasharray={`${length} ${C - length}`} strokeDashoffset={offset} />
              {status && status !== "missing" && (
                <circle
                  className={`tb-ring__fill is-${status}`}
                  cx="60"
                  cy="60"
                  r={R}
                  strokeDasharray={`${status === "covered" ? length : length / 2} ${C}`}
                  strokeDashoffset={offset}
                  style={{ animationDelay: `${i * 90}ms` }}
                />
              )}
            </g>
          );
        })}
      </svg>
      <div className="tb-ring__centre" aria-hidden>
        {coverage === null ? (
          <>
            <strong>{total}</strong>
            <span>key points</span>
          </>
        ) : (
          <>
            <strong>
              {coverage}
              <small>%</small>
            </strong>
            <span>covered</span>
          </>
        )}
      </div>
    </div>
  );
}
