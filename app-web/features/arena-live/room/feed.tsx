import type { LiveView } from "@/lib/domain/arena-live/live-view";

const SHOWN_MS = 6_500;

/** What just happened, in words, newest last. Read out politely, so a student who cannot see the scene can follow it. */
export function Feed({ view, now }: { view: LiveView; now: number }) {
  const lines = view.feed.filter((e) => e.words && now - e.at < SHOWN_MS).slice(-3);
  const name = (id?: string) => view.players.find((p) => p.id === id)?.name;
  return (
    <ul className="lv-feed" aria-live="polite">
      {lines.map((e) => (
        <li key={e.n} data-team={e.team} data-kind={e.kind}>
          {e.kind === "cheer" && <b>{name(e.player)}</b>}
          {e.words}
        </li>
      ))}
    </ul>
  );
}
