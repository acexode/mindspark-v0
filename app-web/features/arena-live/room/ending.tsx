"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { ArrowClockwise, Crown } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { WORLDS } from "../worlds/meta";
import type { WorldUi } from "../worlds/ui";
import type { Room } from "./use-room";

/** The end of a game: who it went to, what you did, and the way back in with the same people. */
export function Ending({ room, world }: { room: Room; world: WorldUi }) {
  const { view, act } = room;
  const meta = WORLDS[view.world];
  const won = Boolean(view.winners?.includes(view.myTeam));
  const { shout, line } = world.ending(view, won);
  const order = view.scores.map((s, team) => ({ ...s, team })).sort((a, b) => b.score - a.score);
  const collected = useRef(-1);

  useEffect(() => {
    if (collected.current === view.games) return;
    collected.current = view.games;
    void fetch(`/api/v1/arena/rooms/${view.code}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ do: "collect" }) }).catch(() => undefined);
  }, [view.code, view.games]);

  return (
    <div className="lv-ending" data-won={won || undefined}>
      <div className="lv-ending__words" role="status">
        <h1>{shout}</h1>
        <p>{line}</p>
      </div>
      <ol className="lv-podium">
        {order.map((s) => (
          <li key={s.team} data-team={s.team} data-mine={s.team === view.myTeam || undefined}>
            <span>
              {view.winners?.includes(s.team) && <Crown size={18} weight="fill" aria-label="Winner" />}
              {meta.teams[s.team]}
            </span>
            <b className="num">{s.label}</b>
          </li>
        ))}
      </ol>
      <Mine view={view} stat={meta.stat} />
      <div className="lv-ending__actions">
        {view.leading ? (
          <button type="button" className="lv-btn lv-btn--lg" onClick={() => void act({ do: "again" })}>
            <ArrowClockwise size={19} weight="bold" aria-hidden="true" /> Play again together
          </button>
        ) : (
          <p className="lv-wait">The host can bring everyone back for another</p>
        )}
        <Link className="lv-btn lv-btn--quiet lv-btn--lg" href="/arena">
          Back to the Arena
        </Link>
      </div>
      {view.missed && view.missed.length > 0 && (
        <details className="lv-missed">
          <summary>{view.missed.length === 1 ? "Go over the one you missed" : `Go over the ${view.missed.length} you missed`}</summary>
          <ol>
            {view.missed.map((m, i) => (
              <li key={i}>
                <p>
                  <MathText text={m.question.stem} />
                </p>
                <p>
                  <b>
                    <MathText text={m.question.options.find((o) => o.id === m.reveal.correctOptionId)?.text ?? ""} />
                  </b>
                </p>
                <p>
                  <MathText text={m.reveal.explanation} />
                </p>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}

function Mine({ view, stat }: { view: LiveView; stat: (n: number) => string }) {
  const me = view.players.find((p) => p.id === view.me);
  if (!me) return null;
  return (
    <p className="lv-mine num">
      You: {me.right} of {me.right + me.wrong} right{me.bestStreak > 2 ? `, ${me.bestStreak} in a row` : ""}, {stat(me.stat)}.
    </p>
  );
}
