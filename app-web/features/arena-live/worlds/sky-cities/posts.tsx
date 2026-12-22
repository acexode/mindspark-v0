"use client";

import { CITIES, isEclipse, targetOf, UNPOSTED, worth } from "@/lib/domain/arena-live/worlds/sky-cities";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import type { ChoiceProps } from "../ui";
import { CityMark, CraftMark, PostMark } from "./marks";

const SHOWN = 6;

/** Letters that are not answer letters: each city's own, S for shield, W for workshop. */
export const KEYS: Record<string, string> = { e: "beam:0", n: "beam:1", z: "beam:2", o: "beam:3", s: "shield", w: "mend" };
const keyOf = (post: string) => Object.keys(KEYS).find((k) => KEYS[k] === post)!.toUpperCase();

/** Who in the crew has taken this post, as craft docked along its edge. */
function Docked({ view, post }: { view: LiveView; post: string }) {
  const crew = view.players.filter((p) => p.team === view.myTeam && !p.away && (p.choice ?? UNPOSTED) === post);
  if (crew.length === 0) return null;
  const mine = crew.some((p) => p.id === view.me);
  const others = crew.filter((p) => p.id !== view.me);
  const names = [...(mine ? ["you"] : []), ...others.map((p) => p.name)].join(", ");
  return (
    <span className="sc-docked" title={names}>
      {mine && <i data-me><CraftMark /></i>}
      {others.slice(0, SHOWN).map((p) => (
        <i key={p.id}><CraftMark /></i>
      ))}
      {others.length > SHOWN && <b className="num">+{others.length - SHOWN}</b>}
      <span className="sr-only">Here: {names}</span>
    </span>
  );
}

/** Where to stand for the next question: a beam at one of them, the shield, or the workshop. Seen by the crew as it is made. */
export function Posts({ view, choose, open }: ChoiceProps) {
  const round = view.round;
  if (!round) return null;
  const coming = open ? round.index + 1 : round.index;
  if (coming >= round.total) return null;
  const size = view.players.filter((p) => p.team === view.myTeam && !p.away).length;
  const each = worth(size, coming);
  const [beam, shield, mend] = [each.beam, each.shield, each.mend].map((n) => Math.max(1, Math.round(n)));
  const post = view.myChoice ?? UNPOSTED;
  const locked = !open && view.reveal !== undefined;
  const rivals = CITIES.map((_, team) => team).filter((t) => t < view.teamCount && t !== view.myTeam);
  const say = {
    beam: `takes ${beam}, you keep half`,
    shield: `stops ${shield}, keeps half`,
    mend: `adds ${mend}, can’t be stopped`,
  };
  const press = (value: string) => ({ type: "button" as const, "aria-pressed": post === value, disabled: locked, onClick: () => choose(value) });
  const kind = targetOf(post) !== null ? "beam" : post === "mend" ? "mend" : "shield";
  return (
    <div className="sc-posts" role="group" aria-label={`Your post for round ${coming + 1}`} data-locked={locked || undefined} data-double={isEclipse(coming) || undefined} data-team={view.myTeam} data-rivals={rivals.length}>
      <div className="sc-beam" data-on={kind === "beam" || undefined}>
        <p>
          <PostMark post="beam" size={18} /> <b>Beam</b> {say.beam}
        </p>
        <div>
          {rivals.map((t) => (
            <button key={t} {...press(`beam:${t}`)} data-target data-team={t}>
              <Docked view={view} post={`beam:${t}`} />
              <CityMark team={t} />
              <span>
                <span className="sr-only">Beam at </span>
                {CITIES[t]}
              </span>
              <kbd>{keyOf(`beam:${t}`)}</kbd>
            </button>
          ))}
        </div>
      </div>
      {(["shield", "mend"] as const).map((p) => (
        <button key={p} {...press(p)} data-post={p}>
          <Docked view={view} post={p} />
          <PostMark post={p} size={28} />
          <span>
            {p === "shield" ? "Shield" : "Workshop"}
            <small>{say[p]}</small>
            {p === "shield" && <small>holds a little if you are wrong</small>}
          </span>
          <kbd>{keyOf(p)}</kbd>
        </button>
      ))}
      <p className="sc-say" aria-hidden="true">
        <b>{kind === "beam" ? `Beam at ${CITIES[targetOf(post)!]}` : kind === "mend" ? "Workshop" : "Shield"}</b> {say[kind]}
      </p>
    </div>
  );
}
