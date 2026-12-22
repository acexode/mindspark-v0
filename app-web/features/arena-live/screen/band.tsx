import { useRef } from "react";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { leadOf } from "@/lib/domain/arena-live/screen";
import type { TeamScore } from "@/lib/domain/arena-live/types";
import { WORLDS } from "../worlds/meta";
import { listed } from "../worlds/ui";

const NEWS_MS = 7_000;
/** The scene acts a round out for about this long, so the lead waits rather than give the end away. */
const FILM_MS = 6_500;

const SOCIAL = ["cheer", "joined", "left"];

const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

/** One line along the foot of the picture, as on a match: who is in front, what just happened, how long is left. */
export function Band({ view, now }: { view: LiveView; now: number }) {
  return (
    <div className="ls-band">
      <Lead view={view} now={now} />
      <News view={view} now={now} />
      <Clock view={view} now={now} />
    </div>
  );
}

function Lead({ view, now }: { view: LiveView; now: number }) {
  const meta = WORLDS[view.world];
  const shown = useRef<TeamScore[]>(view.scores);
  const acting = view.round?.phase === "reveal" && now - view.round.from < FILM_MS;
  if (!acting) shown.current = view.scores;
  const { front, by, even } = leadOf(shown.current);
  if (even) return <p className="ls-lead">All level</p>;
  return (
    <p className="ls-lead" data-team={front.length === 1 ? front[0] : undefined} key={front.join()}>
      <b>{listed(front.map((t) => meta.teams[t]!))}</b>
      <span className="num">{front.length > 1 ? "level in front" : `in front by ${meta.gap(by)}`}</span>
    </p>
  );
}

function News({ view, now }: { view: LiveView; now: number }) {
  // Sky Cities plays each round in the sky; what came of it is told afterwards. In the other worlds the words go with the picture.
  const wait = (kind: string) => (view.world === "sky-cities" && !SOCIAL.includes(kind) ? FILM_MS : 0);
  const last = view.feed.filter((e) => e.words && now - e.at >= wait(e.kind) && now - e.at < wait(e.kind) + NEWS_MS).at(-1);
  const name = last?.kind === "cheer" ? view.players.find((p) => p.id === last.player)?.name : undefined;
  return (
    <p className="ls-news" aria-live="polite">
      {last && (
        <span key={last.n} data-team={last.team}>
          {name && <b>{name}: </b>}
          {last.words}
        </span>
      )}
    </p>
  );
}

function Clock({ view, now }: { view: LiveView; now: number }) {
  const { round } = view;
  if (round) {
    const here = view.players.filter((p) => !p.away);
    const answering = round.phase === "question";
    const left = Math.max(0, Math.ceil((round.until - now) / 1000));
    return (
      <p className="ls-clock num" data-low={(answering && left <= 5) || undefined}>
        <span>
          Round {round.index + 1} of {round.total}
          <small>{answering ? `${here.filter((p) => p.in).length} of ${here.length} have answered` : "The answer is up"}</small>
        </span>
        <b>{answering ? left : ""}</b>
      </p>
    );
  }
  const left = Math.max(0, (view.endsAt ?? now) - now);
  return (
    <p className="ls-clock num" data-low={left < 30_000 || undefined}>
      <span>Time left</span>
      <b>{clock(left + 999)}</b>
    </p>
  );
}
