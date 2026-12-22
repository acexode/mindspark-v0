"use client";

import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { lightFront } from "@/lib/domain/arena/light";
import type { StartRequest } from "@/lib/domain/arena/types";
import { LeaveMatch } from "../components/leave-match";
import { useTurnClock } from "../components/use-turn-clock";
import { CityStage } from "../scene/city-stage";
import { SoundButton } from "@/features/arena-sound/sound-button";
import { useWorldSound } from "@/features/arena-sound/use-world-sound";
import { play } from "./sounds";
import { Briefing } from "./briefing";
import { Finale } from "./finale";
import { ClockBar, Hud } from "./hud";
import { SoloQuestion } from "./solo-question";
import type { BattleSetup } from "./types";
import { useBattle } from "./use-battle";
import { VersusQuestion } from "./versus-question";

/** A match, full screen: the city behind, the two sides over the sky, the question in front. */
export function Battle({ setup: given, rematch, finished }: { setup: BattleSetup; rematch: StartRequest; finished: boolean }) {
  // A server action can refresh the page beneath a match, so what it opened with is kept: from then on the match moves itself.
  const [setup] = useState(given);
  const [wasFinished] = useState(finished);
  const router = useRouter();
  const battle = useBattle(setup);
  const { scene, phase, turn, reveal, state, mine, theirs, result, pending, error, notice, announce } = battle;
  const expire = useRef<() => void>(() => undefined);
  const { mode } = setup;

  useEffect(() => {
    if (wasFinished) router.replace(`/arena/match/${setup.matchId}/result`);
  }, [wasFinished, router, setup.matchId]);

  const clock = useTurnClock(
    turn ? { key: `${turn.index}`, graceMs: turn.graceMs, limitMs: turn.limitMs, elapsedMs: turn.elapsedMs } : null,
    phase === "question" && Boolean(turn) && !pending,
    () => expire.current(),
  );

  // Blackout leans in as its answer comes near, and the last five seconds can be heard.
  const answering = phase === "question" && turn ? Math.max(0, clock.t - turn.graceMs) : 0;
  const threat = turn?.opponentMs ? Math.min(1, answering / turn.opponentMs) : 0;
  const opponentIn = phase === "question" && threat >= 1;
  useEffect(() => {
    if (phase === "question") scene.current?.setThreat(threat);
  }, [phase, threat, scene]);
  const lastSeconds = phase === "question" && clock.phase === "answering" && clock.answerLeftMs <= 5_000 ? Math.ceil(clock.answerLeftMs / 1000) : null;
  useEffect(() => {
    if (lastSeconds) play.tick();
  }, [lastSeconds]);

  const index = turn?.index ?? Math.max(0, setup.mine.findIndex((s) => s === "waiting"));
  const live = phase === "question" || phase === "reveal";
  // The score follows the match: louder as it runs out, louder still when it is close or a storm round is on.
  const close = Math.abs(state.light.you - state.light.them) <= 1 ? 0.12 : 0;
  const storm = (turn?.worth ?? 1) > 1 ? 0.22 : 0;
  useWorldSound("blackout", live ? Math.min(1, Math.round((0.34 + 0.45 * (index / setup.total) + close + storm + (phase === "reveal" ? 0.1 : 0)) * 12) / 12) : 0.1);
  const pips = mine.map((s, i) => (phase === "question" && i === index && s === "waiting" ? "now" : s));
  const [front] = useState(() => {
    if (!setup.underWay && mode === "duel") return 1.08;
    return lightFront(setup.state.light.you, setup.state.light.them, battle.solo ? { total: setup.total } : undefined);
  });

  return (
    <div className="bo bo-battle" data-theme="dark" data-phase={phase} data-mode={mode}>
      <CityStage ref={scene} cityId={setup.city.id} versus={mode === "versus"} front={front} storm={mode === "duel" && setup.underWay ? 1 : 0} horizon={0.43} className="bo-battle__sky" />
      <div className="bo-battle__bar">
        {phase === "brief" || phase === "finale" ? (
          <Link className="btn btn--ghost btn--sm" href={setup.mapHref as Route}>
            Back to the map
          </Link>
        ) : (
          <LeaveMatch matchId={setup.matchId} answered={mine.filter((s) => s !== "waiting").length} total={setup.total} />
        )}
        <span className="bo-battle__where">
          {setup.city.name}
          <span> · {setup.topicName ?? setup.subjectName}</span>
        </span>
        <SoundButton className="btn btn--ghost btn--sm" />
      </div>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      {phase === "brief" && !wasFinished && <Briefing setup={setup} onStart={battle.start} />}

      {live && (
        <>
          <Hud mode={mode} state={state} mine={pips} theirs={theirs} ratings={setup.ratings} target={setup.target} index={index} total={setup.total} worth={turn?.worth ?? setup.worths[index] ?? 1} gear={phase === "question" ? turn?.gearUsed : undefined} opponentIn={opponentIn} />
          <div className="bo-floor">
            <ClockBar clock={phase === "question" && turn ? clock : null} graceMs={turn?.graceMs ?? 1} limitMs={turn?.limitMs ?? 1} />
            {notice && phase === "question" && (
              <p className="bo-notice" role="status">
                {notice}
              </p>
            )}
            {turn &&
              (mode === "versus" ? (
                <VersusQuestion key={turn.index} battle={battle} turn={turn} reveal={reveal} reading={clock.phase === "reading"} matchId={setup.matchId} expire={expire} />
              ) : (
                <SoloQuestion key={turn.index} battle={battle} turn={turn} reveal={reveal} matchId={setup.matchId} duel={mode === "duel"} expire={expire} cityName={setup.city.name} />
              ))}
          </div>
        </>
      )}

      {phase === "finale" && result && <Finale setup={setup} result={result} rematch={rematch} />}

      {error && (
        <div className="bo-error" role="alert">
          <p>{error}</p>
          <Link className="btn btn--secondary" href="/arena/blackout">
            Back to the Arena
          </Link>
        </div>
      )}
    </div>
  );
}
