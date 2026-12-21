import Link from "next/link";
import type { ComponentProps, CSSProperties } from "react";
import { CalendarCheck, Exam } from "@phosphor-icons/react/dist/ssr";
import { PHASE_COPY } from "@/lib/domain/utme/targets";
import type { FocusLine, MockSummary, Phase } from "@/lib/domain/utme/types";
import type { UtmeSubjectMeta } from "@/lib/server/utme/service";
import { DrillPlanItem } from "@/features/exam-coach/components/drill-plan-item";
import { StartMockButton } from "./start-mock-button";

interface TodayProps {
  phase: Phase;
  questions: number;
  minutes: number;
  done: number;
  reviewsDue: number;
  focus: FocusLine[];
  subjects: UtmeSubjectMeta[];
  /** The coach's timed drill, when the latest mock showed pacing trouble. */
  drill?: ComponentProps<typeof DrillPlanItem>;
}

export function TodayCard({ phase, questions, minutes, done, reviewsDue, focus, subjects, drill }: TodayProps) {
  const copy = PHASE_COPY[phase];
  const accent = (id: string) => subjects.find((s) => s.subjectId === id)?.accent;
  const finished = done >= questions && questions > 0;
  return (
    <article className="card utme-card">
      <div>
        <span className="utme-card__kicker">
          <CalendarCheck size={16} weight="bold" aria-hidden="true" /> Today · phase {phase} of 3
        </span>
        <h3 style={{ marginTop: 10 }}>{copy.title}</h3>
        <p className="utme-card__lede">{copy.summary}</p>
      </div>
      <dl className="utme-stats">
        <div>
          <dt>Questions</dt>
          <dd>{done > 0 ? `${done}/${questions}` : questions}</dd>
        </div>
        <div>
          <dt>About</dt>
          <dd>{minutes} min</dd>
        </div>
        <div>
          <dt>Reviews due</dt>
          <dd>{reviewsDue}</dd>
        </div>
      </dl>
      {focus.length > 0 && (
        <div className="focus-list" aria-label="What today concentrates on">
          {focus.slice(0, 3).map((f) => (
            <div className="focus-item" key={f.lineId} style={{ "--s": accent(f.subjectId) } as CSSProperties}>
              <span className="focus-item__dot" aria-hidden="true" />
              <div>
                <b>{f.title}</b>
                <p>{f.reason}</p>
              </div>
              <span className="focus-item__count">{f.count} q</span>
            </div>
          ))}
        </div>
      )}
      {drill && <DrillPlanItem {...drill} />}
      <div className="utme-card__actions">
        <Link href="/utme/today" className="btn btn--primary">
          {finished ? "Review today's set" : done > 0 ? "Continue today's set" : "Start today's set"}
        </Link>
      </div>
    </article>
  );
}

interface MockProps {
  mocks: MockSummary[];
  targetTotal: number;
  hasActive: string | null;
}

export function MockCard({ mocks, targetTotal, hasActive }: MockProps) {
  const full = mocks.filter((m) => m.kind === "full").slice(0, 8).reverse();
  const recent = mocks.slice(0, 3);
  return (
    <article className="card utme-card">
      <div>
        <span className="utme-card__kicker">
          <Exam size={16} weight="bold" aria-hidden="true" /> Mock exams
        </span>
        <h3 style={{ marginTop: 10 }}>Sit the full 2-hour paper</h3>
        <p className="utme-card__lede">180 questions in JAMB&apos;s layout. Wrong answers cost nothing, so answer every question.</p>
      </div>
      <MockHistory scores={full.map((m) => m.score)} target={targetTotal} />
      {recent.length > 0 && (
        <nav className="mock-list" aria-label="Recent mocks">
          {recent.map((m) => (
            <Link key={m.id} href={`/utme/mock/${m.id}/review`}>
              <span>
                {m.kind === "full" ? "Full mock" : m.kind === "diagnostic" ? "Diagnostic" : "Subject mock"} ·{" "}
                {new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(m.at))}
              </span>
              <b>{m.score}</b>
              <span>Review →</span>
            </Link>
          ))}
        </nav>
      )}
      <div className="utme-card__actions">
        {hasActive ? (
          <Link className="btn btn--primary" href={`/utme/mock/${hasActive}`}>
            Resume your mock
          </Link>
        ) : (
          <StartMockButton kind="full" label="Start a full mock" />
        )}
        <Link className="btn btn--secondary" href="/utme/mock">
          One subject
        </Link>
      </div>
    </article>
  );
}

function MockHistory({ scores, target }: { scores: number[]; target: number }) {
  if (scores.length < 2) {
    return (
      <div className="mock-history__empty">
        {scores.length === 0 ? "Your full-mock scores will chart here, against the 220 line." : `One full mock so far: ${scores[0]}. A second one starts the trend line.`}
      </div>
    );
  }
  const W = 320;
  const H = 96;
  const max = 400;
  const x = (i: number) => (i / (scores.length - 1)) * W;
  const y = (v: number) => H - (v / max) * H;
  const line = scores.map((s, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(s).toFixed(1)}`).join(" ");
  return (
    <figure className="mock-history">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Full mock scores: ${scores.join(", ")}`}>
        <path className="mock-history__area" d={`${line} L${W},${H} L0,${H} Z`} />
        <line className="mock-history__target" x1="0" x2={W} y1={y(target)} y2={y(target)} />
        <path className="mock-history__line" d={line} />
      </svg>
      <figcaption className="mock-history__legend">
        <span>Last {scores.length} full mocks</span>
        <span>Dashed line: {target}</span>
      </figcaption>
    </figure>
  );
}
