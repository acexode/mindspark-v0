"use client";

import { useEffect, useRef } from "react";
import { cue, endingSound } from "@/features/arena-sound/player";
import { useWorldSound } from "@/features/arena-sound/use-world-sound";
import { COUNTDOWN_MS } from "@/lib/domain/arena-live/types";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { isOurs, type WorldUi } from "../worlds/ui";

const clamp = (x: number) => Math.max(0, Math.min(1, x));

/** How tense a game is, from the clock and the scores alone. A world can add its own reasons. */
export function tensionOf(view: LiveView, now: number, extra = 0): number {
  if (view.status !== "running") return 0;
  if (!view.begun) return 0.16;
  const [best = 0, second = 0] = view.scores.map((s) => s.score).sort((a, b) => b - a);
  const close = best > 0 && second / best > 0.88 ? 0.1 : 0;
  if (view.round) {
    const { index, total, phase } = view.round;
    const last = index === total - 1 ? 0.2 : 0;
    // It pulls back while there is something to read, and swells when the answer is up.
    return clamp(0.32 + 0.45 * (index / total) + (phase === "reveal" ? 0.14 : 0) + close + last + extra);
  }
  const left = (view.endsAt ?? now) - now;
  const gone = 1 - left / ((view.endsAt ?? now) - (view.startsAt ?? now) || 1);
  return clamp(0.36 + 0.42 * gone + close + (left < 45_000 ? 0.25 : 0) + extra);
}

/**
 * Everything a live room plays that is the same in every world; the world's own events go through `world.sound`. On a
 * big screen there is no player: every team is heard alike, nobody's answers are, and the ending is always a win.
 */
export function useSoundtrack(view: LiveView, now: number, world: WorldUi): void {
  const tension = Math.round(tensionOf(view, now, world.tension?.(view) ?? 0) * 12) / 12;
  useWorldSound(view.world, tension);

  const heard = useRef(view.eventCount);
  useEffect(() => {
    const fresh = view.feed.filter((e) => e.n > heard.current);
    heard.current = view.eventCount;
    for (const e of fresh.slice(-6)) {
      if (e.kind === "joined") cue("joined");
      else if (e.kind === "lead" && isOurs(view, e.team)) cue("lead");
      world.sound?.(e, view);
    }
  }, [view, world]);

  const me = view.players.find((p) => p.id === view.me);
  const [right, wrong, streak] = [me?.right ?? 0, me?.wrong ?? 0, me?.streak ?? 0];
  const was = useRef({ right, wrong });
  useEffect(() => {
    if (right > was.current.right) cue(`right${Math.min(6, Math.max(1, streak))}`);
    else if (wrong > was.current.wrong) cue("wrong");
    was.current = { right, wrong };
  }, [right, wrong, streak]);

  const counting = view.status === "running" && !view.begun;
  const lands = view.startsAt;
  useEffect(() => {
    if (counting && lands) cue("countdown", { from: Math.max(0, (COUNTDOWN_MS - (lands - view.now)) / 1000), big: true });
  }, [counting, lands]); // eslint-disable-line react-hooks/exhaustive-deps -- once per countdown

  const choice = view.myChoice;
  const chose = useRef(choice);
  useEffect(() => {
    if (choice && choice !== chose.current && view.begun) cue("choose", { gain: 0.7 });
    chose.current = choice;
  }, [choice, view.begun]);

  // The last seconds, for anyone who still has something to do about them.
  const until = view.round ? (view.round.phase === "question" && !view.reveal ? view.round.until : undefined) : view.begun && view.status === "running" ? view.endsAt : undefined;
  const second = until === undefined ? 0 : Math.ceil((until - now) / 1000);
  const nearly = second > 0 && second <= (view.round ? 5 : 10) ? second : 0;
  useEffect(() => {
    if (nearly) cue("tick", { gain: 0.7 + (10 - nearly) * 0.03 });
  }, [nearly]);

  const over = view.status === "over";
  const finished = useRef(over);
  useEffect(() => {
    if (over && !finished.current) endingSound(Boolean(view.winners?.some((t) => isOurs(view, t))));
    finished.current = over;
  }, [over, view]);
}
