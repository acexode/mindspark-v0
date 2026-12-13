import type { CSSProperties } from "react";
import type { SubjectPrediction, SubjectTarget } from "@/lib/domain/utme/types";
import type { UtmeSubjectMeta } from "@/lib/server/utme/service";
import { SubjectIcon } from "./subject-icon";

interface Props {
  subjects: UtmeSubjectMeta[];
  predictions: SubjectPrediction[];
  targets: SubjectTarget[] | null;
  gaps: Record<string, number>;
}

/** Each subject's predicted range against its target, and the gap in real exam questions. */
export function TargetTable({ subjects, predictions, targets, gaps }: Props) {
  const ordered = targets ? targets.map((t) => subjects.find((s) => s.subjectId === t.subjectId)!).filter(Boolean) : subjects;

  return (
    <div className="card target-table" role="table" aria-label="Subjects, predicted scores and targets">
      <div className="target-row target-row--head" role="row">
        <span role="columnheader">Subject</span>
        <span role="columnheader">Predicted range · target</span>
        <span role="columnheader" style={{ textAlign: "right" }}>Now</span>
        <span role="columnheader" style={{ textAlign: "right" }}>Target</span>
        <span role="columnheader">What it takes</span>
      </div>
      {ordered.map((subject) => {
        const p = predictions.find((x) => x.subjectId === subject.subjectId);
        const t = targets?.find((x) => x.subjectId === subject.subjectId);
        const gap = gaps[subject.subjectId] ?? 0;
        const style = { "--s": subject.accent, "--low": p?.low ?? 0, "--high": p?.high ?? 0, "--mid": p?.mid ?? 0, "--target": t?.target ?? 0 } as CSSProperties;
        return (
          <div className="target-row subject" style={style} role="row" key={subject.subjectId}>
            <div className="target-row__subject" role="cell">
              <span className="target-row__icon">
                <SubjectIcon name={subject.icon} />
              </span>
              <div>
                <div className="target-row__name">{subject.name}</div>
                <div className="target-row__band" data-band={t?.band}>
                  {t ? (t.band === "easy" ? "Strong subject" : "Common topics only") : `${subject.questionCount} questions`}
                </div>
              </div>
            </div>
            <div className="subject-meter" role="cell" aria-label={p ? `${p.low} to ${p.high}${t ? `, target ${t.target}` : ""}` : "No estimate yet"}>
              <span className="subject-meter__track" />
              {p && p.evidence > 0 && <span className="subject-meter__band" />}
              {p && p.evidence > 0 && <span className="subject-meter__mid" />}
              {t && <span className="subject-meter__target" />}
            </div>
            <div className="target-row__value" role="cell">
              {p && p.evidence > 0 ? p.mid : "—"}
              <small>of 100</small>
            </div>
            <div className="target-row__value" role="cell">
              {t ? t.target : "—"}
              <small>target</small>
            </div>
            <div role="cell" className={`target-row__gap${t && gap === 0 ? " target-row__gap--met" : ""}`} title={t?.reason}>
              {!t ? (
                "Set after your diagnostic"
              ) : gap === 0 ? (
                "At target. Keep it there with reviews."
              ) : (
                <>
                  <b>{gap} more</b> correct answer{gap === 1 ? "" : "s"} of {subject.questionCount}
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
