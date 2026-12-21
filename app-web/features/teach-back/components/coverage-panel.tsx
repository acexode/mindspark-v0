import { SealCheck } from "@phosphor-icons/react";
import type { TeachBackView } from "@/lib/domain/teach-back/view";
import { BADGE_COVERAGE } from "@/lib/domain/teach-back/result";
import { CoverageRing } from "./coverage-ring";
import { KeyPointList } from "./key-point-list";

interface CoveragePanelProps {
  view: TeachBackView | null;
  pointCount: number;
  flagged: ReadonlySet<string>;
  askingAbout?: string;
}

const longDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** The hero of the page: the coverage ring and the key-point checklist, calm and always in view on a wide screen. */
export function CoveragePanel({ view, pointCount, flagged, askingAbout }: CoveragePanelProps) {
  const covered = view?.points.filter((p) => p.status === "covered").length ?? 0;
  return (
    <aside className="tb-panel" aria-label="Your coverage">
      <div className="tb-panel__card">
        <div className="tb-panel__head">
          <CoverageRing statuses={view ? view.points.map((p) => p.status) : null} total={pointCount} coverage={view ? view.coverage : null} />
          <div className="tb-panel__summary">
            <p className="tb-panel__kicker">Key points</p>
            {view ? (
              <p className="tb-panel__line">
                <strong>{covered}</strong> of {pointCount} explained
              </p>
            ) : (
              <p className="tb-panel__line">The lesson has {pointCount} ideas to cover.</p>
            )}
            <p className="tb-panel__sub">
              {view ? (view.best > view.coverage ? `Your best is ${view.best}%.` : "Coverage, not a grade.") : `Cover ${BADGE_COVERAGE}% with nothing wrong to earn Teaching Mastery.`}
            </p>
          </div>
        </div>
        <KeyPointList points={view?.points ?? null} total={pointCount} flagged={flagged} askingAbout={askingAbout} />
      </div>

      {view?.badge.earnedOn && (
        <div className={`tb-badge${view.badge.isNew ? " is-new" : ""}`}>
          <span className="tb-badge__seal" aria-hidden>
            <SealCheck size={28} weight="fill" />
          </span>
          <div>
            <p className="tb-badge__name">Teaching Mastery</p>
            <p className="tb-badge__date">Earned {longDate(view.badge.earnedOn)}</p>
          </div>
        </div>
      )}
    </aside>
  );
}

/** The badge moment, in the conversation: quiet, specific, once. */
export function BadgeMoment({ subtopicName }: { subtopicName: string }) {
  return (
    <div className="tb-moment" role="status">
      <span className="tb-moment__seal" aria-hidden>
        <SealCheck size={40} weight="fill" />
      </span>
      <div>
        <p className="tb-moment__kicker">Badge earned</p>
        <p className="tb-moment__title">Teaching Mastery: {subtopicName}</p>
        <p className="tb-moment__body">You explained it clearly enough to teach someone else, with nothing wrong. That is the surest sign you understand it.</p>
      </div>
    </div>
  );
}
