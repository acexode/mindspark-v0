"use client";

import { Robot, Trophy, User, CalendarCheck } from "@phosphor-icons/react";
import { formatClock } from "@/lib/domain/arena/timing";
import { Pips, type PipState } from "./pips";

export type Opponent =
  | { kind: "bot"; name: string; rating: number; states: PipState[]; score: number; answered: boolean }
  | { kind: "best"; score: number; total: number; ms: number }
  | { kind: "first-run" }
  | { kind: "weekly"; week: string; setCode: string };

interface Props {
  you: { states: PipState[]; score: number; rating?: number };
  opponent: Opponent;
  index: number;
  total: number;
  /** Shown in place of the clock between questions. */
  idle?: string;
  clock: { phase: "reading" | "answering" | "over"; graceLeftMs: number; answerLeftMs: number; graceMs: number; limitMs: number } | null;
}

/** The head-to-head band: the student on the left, the opponent (or their best, or the week's set) on the right, the clock between. */
export function Scoreboard({ you, opponent, index, total, clock, idle = "Getting ready" }: Props) {
  const reading = clock?.phase === "reading";
  const share = !clock ? 0 : reading ? 1 - clock.graceLeftMs / clock.graceMs : clock.answerLeftMs / clock.limitMs;
  const seconds = clock ? Math.ceil((reading ? clock.graceLeftMs : clock.answerLeftMs) / 1000) : 0;
  const low = clock?.phase === "answering" && clock.answerLeftMs <= 5_000;

  return (
    <section className="arena-board" aria-label="Scoreboard">
      <div className="arena-side">
        <span className="arena-side__avatar" aria-hidden="true">
          <User size={18} weight="bold" />
        </span>
        <div className="arena-side__body">
          <div className="arena-side__name">
            You{you.rating !== undefined && <small className="num"> {you.rating}</small>}
          </div>
          <Pips states={you.states} label="Your answers" />
        </div>
        <b className="arena-side__score num" aria-label={`Your score ${you.score}`}>
          {you.score}
        </b>
      </div>

      <div className="arena-clock" data-phase={clock?.phase ?? "idle"} data-low={low || undefined}>
        <span className="arena-clock__q num">
          {Math.min(index + 1, total)} <span>of {total}</span>
        </span>
        <div className="arena-clock__track" aria-hidden="true">
          <i style={{ transform: `scaleX(${Math.max(0, Math.min(1, share))})` }} />
        </div>
        <span className="arena-clock__label" aria-hidden="true">
          {!clock ? idle : reading ? `Reading time · ${seconds} s` : clock.phase === "answering" ? `${seconds} s left` : "Time"}
        </span>
      </div>

      <OpponentSide opponent={opponent} />
    </section>
  );
}

function OpponentSide({ opponent }: { opponent: Opponent }) {
  if (opponent.kind === "bot") {
    return (
      <div className="arena-side arena-side--right">
        <b className="arena-side__score num" aria-label={`${opponent.name}'s score ${opponent.score}`}>
          {opponent.score}
        </b>
        <div className="arena-side__body">
          <div className="arena-side__name">
            {opponent.name}
            <small className="num"> {opponent.rating}</small>
            {opponent.answered && <span className="arena-side__tag">answered</span>}
          </div>
          <Pips states={opponent.states} label={`${opponent.name}'s answers`} />
        </div>
        <span className="arena-side__avatar arena-side__avatar--bot" aria-hidden="true">
          <Robot size={18} weight="bold" />
        </span>
      </div>
    );
  }
  const [icon, title, line] =
    opponent.kind === "best"
      ? [<Trophy key="i" size={18} weight="bold" />, "Your best", `${opponent.score} of ${opponent.total} in ${formatClock(opponent.ms)}`]
      : opponent.kind === "weekly"
        ? [<CalendarCheck key="i" size={18} weight="bold" />, opponent.week, `Set ${opponent.setCode}`]
        : [<Trophy key="i" size={18} weight="bold" />, "First run", "This one sets your best"];
  return (
    <div className="arena-side arena-side--right arena-side--target">
      <div className="arena-side__body">
        <div className="arena-side__name">{title}</div>
        <div className="arena-side__line num">{line}</div>
      </div>
      <span className="arena-side__avatar arena-side__avatar--bot" aria-hidden="true">
        {icon}
      </span>
    </div>
  );
}
