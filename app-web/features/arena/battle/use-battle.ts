"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { lightFront } from "@/lib/domain/arena/light";
import type { Gear, MatchResult } from "@/lib/domain/arena/types";
import type { AnswerView, ArenaError } from "@/lib/server/arena/play";
import { finishMatch, openTurn } from "../server/actions";
import type { PipState } from "../components/pips";
import type { CityScene } from "../scene/scene";
import { play, startHum, stopHum } from "../scene/sound";
import type { BattleSetup, LiveTurn } from "./types";

export type Phase = "brief" | "question" | "reveal" | "finale";

/** Blackout's reply lands a beat after the student's own, so each can be seen. */
const REPLY_MS = 950;
const markOf = (right: boolean, blank: boolean): PipState => (blank ? "blank" : right ? "right" : "wrong");

/**
 * One match on screen. The server decides everything (which question, who was right, how much light); this moves the
 * match along and tells the scene and the sound what just happened.
 */
export function useBattle(setup: BattleSetup) {
  const { matchId, mode } = setup;
  const solo = mode === "best" || mode === "weekly";
  const scene = useRef<CityScene | null>(null);
  const busy = useRef(false);
  const reply = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Blackout's reply while it is still to come, so moving on quickly does not lose it. */
  const owed = useRef<(() => void) | null>(null);
  const [phase, setPhase] = useState<Phase>(setup.underWay ? "question" : "brief");
  const [turn, setTurn] = useState<LiveTurn | null>(null);
  const [reveal, setReveal] = useState<AnswerView | null>(null);
  const [state, setState] = useState(setup.state);
  const [mine, setMine] = useState(setup.mine);
  const [theirs, setTheirs] = useState(setup.theirs);
  const [result, setResult] = useState<MatchResult | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");

  const front = useCallback((light: { you: number; them: number }) => lightFront(light.you, light.them, solo ? { total: setup.total } : undefined), [solo, setup.total]);

  // The opening shot: the city is lit, then the storm rolls in and takes half of it.
  useEffect(() => {
    if (setup.underWay || solo || mode !== "duel") return;
    const id = setTimeout(() => {
      scene.current?.setStorm(1);
      scene.current?.setFront(0.5, true);
    }, 700);
    return () => clearTimeout(id);
  }, [setup.underWay, solo, mode]);

  useEffect(() => () => {
    clearTimeout(reply.current);
    stopHum();
  }, []);

  const finish = useCallback(async () => {
    clearTimeout(reply.current);
    owed.current?.();
    setPending(true);
    const done = await finishMatch(matchId);
    setPending(false);
    if ("error" in done) return setError(done.error);
    setResult(done);
    setPhase("finale");
    const city = scene.current;
    const won = mode === "duel" ? done.outcome === "win" : mode === "versus" ? done.outcome !== "draw" : done.score === done.total;
    if (mode === "versus") {
      if (done.outcome === "win") city?.celebrate();
      else if (done.outcome === "loss") {
        city?.celebrate();
        city?.setFront(-0.08, true);
      }
    } else if (won) city?.celebrate();
    else if (done.outcome === "loss") city?.setFront(0.12, true);
    if (won) play.upNepa();
    else if (done.outcome === "loss") play.powerCut();
  }, [matchId, mode]);

  const next = useCallback(
    async (gear?: Gear | null) => {
      clearTimeout(reply.current);
      owed.current?.();
      setPending(true);
      setNotice(null);
      const view = await openTurn(matchId, gear ?? undefined);
      setPending(false);
      if ("error" in view) return setError(view.error);
      if (view.done) return void finish();
      setTurn(view);
      setReveal(null);
      setState(view.state);
      setPhase("question");
      setAnnounce(`Question ${view.index + 1} of ${view.total}.${view.worth > 1 ? " Storm round: double light." : ""}`);
      scene.current?.setThreat(0);
      scene.current?.setFront(front(view.state.light));
    },
    [matchId, finish, front],
  );

  const start = useCallback(() => {
    startHum();
    if (mode === "duel") play.powerCut();
    void next();
  }, [mode, next]);

  // A reload in the middle of a match goes straight back to the question, on the same clock.
  const resumed = useRef(false);
  useEffect(() => {
    if (!setup.underWay || resumed.current) return;
    resumed.current = true;
    void next();
  }, [setup.underWay, next]);

  const resolve = useCallback(
    (view: AnswerView) => {
      setReveal(view);
      setPhase("reveal");
      const { won, versus } = view;
      const at = <T,>(list: T[], value: T) => list.map((s, i) => (i === view.index ? value : s));
      setMine((m) => at(m, versus ? markOf(versus.aRight, !versus.a) : markOf(view.correct, view.timedOut)));
      const before = { you: view.state.light.you - won.you, them: view.state.light.them - won.them };
      const city = scene.current;
      const theirPip = versus ? markOf(versus.bRight, !versus.b) : view.opponent ? markOf(view.opponent.correct, false) : null;

      const answerBack = () => {
        owed.current = null;
        city?.setThreat(0);
        if (theirPip) setTheirs((m) => at(m, theirPip));
        setState(view.state);
        city?.setFront(front(view.state.light));
        if (won.them > 0) {
          city?.strike(won.them);
          if (versus) play.lightsOn(won.them);
          else play.thunder();
        } else if (view.opponent?.correct) {
          city?.blocked();
          play.shield();
        }
        if (view.state.gear.ready > state.gear.ready) play.charge();
      };

      if (won.you > 0) {
        setState((s) => ({ ...s, light: { you: view.state.light.you, them: before.them } }));
        city?.setFront(front({ you: view.state.light.you, them: before.them }));
        city?.surge(won.you);
        play.lightsOn(won.you);
        owed.current = answerBack;
        reply.current = setTimeout(answerBack, REPLY_MS);
      } else answerBack();

      const light = view.state.light;
      const verdict = versus
        ? `Player 1 ${versus.aRight ? "right" : "wrong"}, player 2 ${versus.bRight ? "right" : "wrong"}.`
        : view.correct ? "Right." : view.timedOut ? "Time ran out." : "Not this one.";
      setAnnounce(`${verdict} ${solo ? `${light.you} lit.` : `Light: ${light.you} to ${light.them}.`}`);
    },
    [front, solo, state.gear.ready],
  );

  const submit = useCallback(
    async (send: () => Promise<AnswerView | ArenaError>) => {
      if (busy.current || phase !== "question") return;
      busy.current = true;
      setPending(true);
      const view = await send();
      busy.current = false;
      setPending(false);
      if ("error" in view) {
        // Already closed (a slow connection, a second tab): say so, then move on with the server's view.
        await next();
        setNotice("That question had already closed, so it counts as time run out. Here is the next one.");
        return;
      }
      resolve(view);
    },
    [phase, next, resolve],
  );

  return { scene, phase, turn, reveal, state, mine, theirs, result, pending, error, notice, announce, start, next, finish, submit, solo };
}
