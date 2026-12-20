import { ConfidenceMeter } from "@/components/ui/confidence-chips";
import { calibrationSentence, type Calibration } from "@/lib/domain/confidence/calibration";

/**
 * How far the student can trust their own certainty: one sentence, then accuracy at each level.
 * Only rendered once there are enough rated answers (the caller passes null before that).
 */
export function CalibrationCard({ data }: { data: Calibration }) {
  const sentence = calibrationSentence(data);
  return (
    <section className="card card--padded calib" aria-labelledby="calib-title">
      <div className="calib__head">
        <h2 id="calib-title" className="heading-4">
          How sure, how right
        </h2>
        <span className="text-xs text-muted">{data.rated} rated answers</span>
      </div>
      {sentence && <p className="calib__line">{sentence}</p>}
      <ul className="calib__rows">
        {data.levels.map((level) => (
          <li key={level.level}>
            <span className="calib__level">
              <ConfidenceMeter level={level.level} />
              {level.label}
            </span>
            <span className="calib__track" aria-hidden>
              <span style={{ width: `${level.accuracy ?? 0}%` }} />
            </span>
            <span className="calib__pct text-num">{level.accuracy === null ? "–" : `${level.accuracy}%`}</span>
            <span className="calib__count text-xs text-muted">
              {level.count === 0 ? "not used yet" : `right ${level.correct} of ${level.count}`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
