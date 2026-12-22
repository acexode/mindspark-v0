"use client";

import type { CSSProperties } from "react";
import { ArrowDown, ArrowUp, Check, Minus } from "@phosphor-icons/react";
import { canVote, isLastDive, PIECES, RISE, worthOf, type BronzesGame, type Dive, type Vote } from "@/lib/domain/arena-live/worlds/bronzes";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import type { ChoiceProps } from "../ui";

export const KEYS: Record<string, Vote> = { u: "up", s: "stay", g: "deeper" };
const ROWS: Array<{ vote: Vote; name: string; key: string; Icon: typeof ArrowUp }> = [
  { vote: "up", name: "Send it up", key: "U", Icon: ArrowUp },
  { vote: "stay", name: "Stay", key: "S", Icon: Minus },
  { vote: "deeper", name: "Go deeper", key: "G", Icon: ArrowDown },
];
/** How many voters are shown by their initials, and how many on a phone. */
const FACES = 5;
const FEW = 3;

const next = (dive: Dive, depth: number): string => `Next: ${PIECES[dive.finds[depth - 1]!].name}, worth ${depth}`;

/** What each vote would do, from where this crew is now. */
function outcome(dive: Dive, vote: Vote): string {
  if (vote === "up") {
    const to = Math.max(1, dive.depth - RISE);
    if (!canVote(dive, "up")) return "There is nothing in the net";
    return `${worthOf(dive.net)} home for good. You ${to === dive.depth ? "stay at" : "rise to"} depth ${to}`;
  }
  if (vote === "deeper") return canVote(dive, "deeper") ? next(dive, dive.depth + 1) : "This is as deep as it goes";
  return next(dive, dive.depth);
}

/** The same in two or three words, where the three votes stand side by side on a phone. */
function brief(dive: Dive, vote: Vote): string {
  if (!canVote(dive, vote)) return vote === "up" ? "Net is empty" : "No deeper";
  return vote === "up" ? `${worthOf(dive.net)} home` : `Next worth ${dive.depth + (vote === "deeper" ? 1 : 0)}`;
}

/** What the last answer did to this crew. */
function Outcome({ dive, crew, last }: { dive: Dive; crew: number; last: boolean }) {
  if (!dive.last) return null;
  const { ok, right, of, lost } = dive.last;
  const lifted = (last ? dive.home : dive.net).at(-1);
  return (
    <p className="bz-outcome" data-ok={ok || undefined}>
      <b>{ok && lifted ? `You lifted ${PIECES[lifted.id].name}, worth ${lifted.worth}.` : lost ? `She woke, and took ${lost} from your net.` : "She stirred, but your net was empty."}</b> {crew > 1 && `${right} of ${of} of you ${right === 1 ? "was" : "were"} right. `}
      {ok ? last && "The net is home." : "What is home is safe."}
    </p>
  );
}

function Voters({ view, vote }: { view: LiveView; vote: Vote }) {
  const { votes } = view.game as BronzesGame;
  const mates = view.players.filter((p) => p.team === view.myTeam);
  const here = mates.filter((p) => votes[p.id] === vote).sort((a, b) => Number(b.id === view.me) - Number(a.id === view.me));
  if (here.length === 0) return <span className="bz-voters" />;
  return (
    <span className="bz-voters" data-team={view.myTeam}>
      <span className="sr-only">Voted by {here.map((p) => (p.id === view.me ? "you" : p.name)).join(", ")}</span>
      {here.slice(0, FACES).map((p, i) => (
        // Computers have made up their minds already; they are shown one by one, so nobody is hurried by them.
        <i key={p.id} aria-hidden="true" title={p.name} data-me={p.id === view.me || undefined} style={{ zIndex: FACES - i, "--wait": p.computer ? `${900 + mates.indexOf(p) * 650}ms` : "0ms" } as CSSProperties}>
          {p.id === view.me ? "You" : p.name.split(" ").map((w) => w[0]).join("")}
        </i>
      ))}
      {here.length > FACES && <em className="bz-long" aria-hidden="true">+{here.length - FACES}</em>}
      {here.length > FEW && <em className="bz-brief" aria-hidden="true">+{here.length - FEW}</em>}
    </span>
  );
}

/** Between questions, the crew's vote, set out like the water it is about. During one, what is at stake. */
export function CrewVote({ view, choose, open }: ChoiceProps) {
  const game = view.game as BronzesGame | null;
  const dive = game?.dives[view.myTeam];
  if (!game || !dive) return null;
  const last = isLastDive(view.round);
  const crew = view.players.filter((p) => p.team === view.myTeam && !p.away).length;
  const net = worthOf(dive.net);

  if (!open) {
    return (
      <p className="bz-stake" data-last={last || undefined}>
        {last ? (
          <>
            <b>Last dive.</b> {net ? `Be right and ${net} in the net comes home. Be wrong and she keeps it.` : `Be right and ${PIECES[dive.finds[dive.depth - 1]!].name} comes home.`}
          </>
        ) : (
          <>
            {next(dive, dive.depth)}. {net ? <b>In the net: {net}</b> : "The net is empty."}
          </>
        )}
      </p>
    );
  }
  const mine = game.votes[view.me];
  return (
    <div className="bz-choice">
      <Outcome dive={dive} crew={crew} last={last} />
      {!last && (
        <>
          <h3>{crew > 1 ? "Vote with your crew" : "What next?"} {crew > 1 && <small>Most votes wins. A tie takes the safer.</small>}</h3>
          <div className="bz-vote" role="group" aria-label="Vote">
            {ROWS.map(({ vote, name, key, Icon }) => (
              <button key={vote} type="button" data-vote={vote} aria-pressed={mine === vote} disabled={!canVote(dive, vote)} onClick={() => choose(vote)}>
                <span className="bz-vote__mark" aria-hidden="true">
                  {mine === vote ? <Check size={18} weight="bold" /> : <Icon size={18} weight="bold" />}
                </span>
                <span className="bz-vote__words">
                  <b>
                    {name} <kbd>{key}</kbd>
                  </b>
                  <small className="bz-long">{outcome(dive, vote)}</small>
                  <small className="bz-brief">{brief(dive, vote)}</small>
                </span>
                <Voters view={view} vote={vote} />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
