import { Crown } from "@phosphor-icons/react";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { WORLDS } from "../worlds/meta";
import type { WorldUi } from "../worlds/ui";

/** The countdown, with how to play beside it for anyone who has not been here before. */
export function Soon({ view, now }: { view: LiveView; now: number }) {
  const left = Math.max(1, Math.ceil(((view.startsAt ?? now) - now) / 1000));
  return (
    <div className="ls-soon" role="status">
      <strong className="num" key={left} aria-hidden="true">
        {left}
      </strong>
      <ol>
        {WORLDS[view.world].how.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ol>
    </div>
  );
}

/** Who it went to, and how close it was. */
export function Verdict({ view, world }: { view: LiveView; world: WorldUi }) {
  const { shout, line } = world.verdict(view);
  const order = view.scores.map((s, team) => ({ ...s, team })).sort((a, b) => b.score - a.score);
  const most = Math.max(1, order[0]?.score ?? 1);
  return (
    <div className="ls-verdict">
      <div role="status">
        <h1>{shout}</h1>
        <p>{line}</p>
      </div>
      <ol>
        {order.map((s) => (
          <li key={s.team} data-team={s.team} data-won={view.winners?.includes(s.team) || undefined}>
            <i aria-hidden="true" style={{ width: `${Math.max(2, (s.score / most) * 100)}%` }} />
            <span>
              {WORLDS[view.world].teams[s.team]}
              {view.winners?.includes(s.team) && <Crown size="1em" weight="fill" aria-label="Winner" />}
            </span>
            <b className="num">{s.label}</b>
          </li>
        ))}
      </ol>
    </div>
  );
}
