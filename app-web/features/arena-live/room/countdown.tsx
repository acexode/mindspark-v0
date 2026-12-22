import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { WORLDS } from "../worlds/meta";

/** The last few seconds before a game, with your side named so nobody starts by asking. */
export function Countdown({ view, now }: { view: LiveView; now: number }) {
  const meta = WORLDS[view.world];
  const left = Math.max(1, Math.ceil(((view.startsAt ?? now) - now) / 1000));
  const crew = view.players.filter((p) => p.team === view.myTeam && p.id !== view.me && !p.away);
  return (
    <div className="lv-count" role="status">
      <p>
        You are in the <b data-team={view.myTeam}>{meta.teams[view.myTeam]}</b> {meta.side}
        {crew.length > 0 && ` with ${crew.length === 1 ? crew[0]!.name : `${crew.length} others`}`}
      </p>
      <strong className="num" key={left} aria-hidden="true">
        {left}
      </strong>
      <ol>
        {meta.how.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ol>
    </div>
  );
}
