import { CloudLightning, Lightning, ShieldCheck } from "@phosphor-icons/react";
import type { ArenaMode, Gear } from "@/lib/domain/arena/types";
import type { BattleState } from "@/lib/server/arena/play";
import { Pips, type PipState } from "../components/pips";
import type { ClockState } from "../components/use-turn-clock";
import { GEAR_WORDS, sides } from "./types";

interface Props {
  mode: ArenaMode;
  state: BattleState;
  mine: PipState[];
  theirs: PipState[];
  ratings?: { you: number; them: number };
  target?: string;
  index: number;
  total: number;
  worth: number;
  gear?: Gear;
  opponentIn: boolean;
}

/** The two sides' light, over the sky, with the round between them. */
export function Hud({ mode, state, mine, theirs, ratings, target, index, total, worth, gear, opponentIn }: Props) {
  const names = sides(mode);
  return (
    <section className="bo-hud" aria-label="Score">
      <div className="bo-side">
        <span className="bo-side__name">
          {names.you}
          {ratings && <small className="num">{ratings.you}</small>}
        </span>
        <b className="bo-side__light num" key={`you-${state.light.you}`} aria-label={`${names.you}: ${state.light.you} light`}>
          {state.light.you}
        </b>
        <Pips states={mine} label={`${names.you === "You" ? "Your" : "Player 1's"} answers`} />
        {mode === "duel" && <Charge state={state} gear={gear} />}
      </div>

      <div className="bo-round">
        <span className="num">
          {Math.min(index + 1, total)} <small>of {total}</small>
        </span>
        {worth > 1 && (
          <span className="bo-round__storm">
            <CloudLightning size={16} weight="fill" aria-hidden="true" /> Storm round: double light
          </span>
        )}
      </div>

      {names.them ? (
        <div className="bo-side bo-side--them" data-rival={mode === "versus" || undefined}>
          <span className="bo-side__name">
            {ratings && <small className="num">{ratings.them}</small>}
            {names.them}
          </span>
          <b className="bo-side__light num" key={`them-${state.light.them}`} aria-label={`${names.them}: ${state.light.them} light`}>
            {state.light.them}
          </b>
          <Pips states={theirs} label={`${names.them}'s answers`} />
          {opponentIn && <span className="bo-side__in">Blackout has answered</span>}
        </div>
      ) : (
        <div className="bo-side bo-side--them">
          <span className="bo-side__name">To beat</span>
          <span className="bo-side__target num">{target ?? "Set the first score"}</span>
        </div>
      )}
    </section>
  );
}

function Charge({ state, gear }: { state: BattleState; gear?: Gear }) {
  if (gear) {
    return (
      <span className="bo-gear-on" data-gear={gear}>
        {gear === "inverter" ? <ShieldCheck size={16} weight="fill" aria-hidden="true" /> : <Lightning size={16} weight="fill" aria-hidden="true" />}
        {GEAR_WORDS[gear].active}
      </span>
    );
  }
  const { ready, run } = state.gear;
  const words = ready > 0 ? `${ready} gear ready` : run > 0 ? "One more in a row charges your gear" : "Two in a row charges your gear";
  return (
    <span className="bo-charge" data-ready={ready > 0 || undefined}>
      <span className="bo-charge__cells" aria-hidden="true">
        <i data-on={ready > 0 || run > 0 || undefined} />
        <i data-on={ready > 0 || undefined} />
      </span>
      {words}
    </span>
  );
}

/** The clock, a line of light along the top of the question: white while reading, gold while answering. */
export function ClockBar({ clock, graceMs, limitMs }: { clock: ClockState | null; graceMs: number; limitMs: number }) {
  const reading = clock?.phase === "reading";
  const share = !clock ? 0 : reading ? 1 - clock.graceLeftMs / graceMs : clock.answerLeftMs / limitMs;
  const seconds = clock ? Math.ceil((reading ? clock.graceLeftMs : clock.answerLeftMs) / 1000) : 0;
  const low = clock?.phase === "answering" && clock.answerLeftMs <= 5_000;
  return (
    <div className="bo-clock" data-phase={clock?.phase ?? "idle"} data-low={low || undefined} aria-hidden="true">
      <i style={{ transform: `scaleX(${Math.max(0, Math.min(1, share))})` }} />
      <span className="num">{!clock ? "" : reading ? `Read: ${seconds}` : `${seconds} s`}</span>
    </div>
  );
}
