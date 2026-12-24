import { QrCode } from "@/components/ui/qr-code";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { WORLDS } from "../worlds/meta";

/** While people come in: the code, as big as it will go, a QR code for phones, and every name as it arrives under its team. */
export function Gather({ view, address, link }: { view: LiveView; address?: string; link?: string }) {
  const meta = WORLDS[view.world];
  const teams = Array.from({ length: view.teamCount }, (_, i) => i);
  const here = view.players.filter((p) => !p.away).length;
  return (
    <div className="ls-gather" data-qr={link ? "" : undefined}>
      {link && (
        <div className="ls-scan">
          <QrCode text={link} label={`QR code to join room ${view.code.split("").join(" ")}`} />
          <p>Scan to join</p>
        </div>
      )}
      <section aria-labelledby="ls-code">
        <h1 id="ls-code">
          {address ? (
            <>
              {link ? "Or go to" : "Go to"} <b>{address}</b> and type
            </>
          ) : (
            "Open the Arena and type"
          )}
        </h1>
        <p className="ls-code num" aria-label={view.code.split("").join(" ")}>
          {view.code.split("").map((c, i) => (
            <span key={i} aria-hidden="true">
              {c}
            </span>
          ))}
        </p>
        <p className="ls-here num">
          {here === 1 ? "1 player is here" : `${here} players are here`}
        </p>
      </section>
      <div className="ls-sides" data-many={here > 16 || undefined}>
        {teams.map((t) => {
          const crew = view.players.filter((p) => p.team === t);
          return (
            <section key={t} data-team={t} aria-label={meta.teams[t]}>
              <h2>
                {meta.teams[t]} <span className="num">{crew.length}</span>
              </h2>
              <ul>
                {crew.map((p) => (
                  <li key={p.id} data-away={p.away || undefined}>
                    {p.name}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
