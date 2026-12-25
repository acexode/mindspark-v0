"use client";

import { useState } from "react";
import { Check, Copy, Desktop, Minus, Play, Plus, ProjectorScreen, Shuffle, X } from "@phosphor-icons/react";
import { QrCode } from "@/components/ui/qr-code";
import type { BotLevel } from "@/lib/domain/arena-live/act";
import { MAX_PLAYERS, WORLD_IDS } from "@/lib/domain/arena-live/types";
import { WORLDS } from "../worlds/meta";
import { SoundHint } from "./sound-hint";
import type { Room } from "./use-room";
import { copyText } from "@/lib/utils/copy-text";

const LEVELS: Array<[BotLevel, string]> = [["easy", "Easy"], ["fair", "Fair"], ["strong", "Strong"]];

/** Where a room gathers: the code to read out, the teams to join, and the host's few controls. */
export function Lobby({ room, link }: { room: Room; link?: string }) {
  const { view, act } = room;
  const meta = WORLDS[view.world];
  const [level, setLevel] = useState<BotLevel>("fair");
  const [copied, setCopied] = useState(false);
  const teams = Array.from({ length: view.teamCount }, (_, i) => i);
  const empty = teams.some((t) => !view.players.some((p) => p.team === t));
  const mine = view.players.find((p) => p.id === view.me);

  async function copy() {
    // If it can't be copied, the code is on the screen to read out.
    if (!(await copyText(link ?? view.code))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1_800);
  }

  return (
    <div className="lv-lobby">
      <section className="lv-invite" aria-labelledby="code-title">
        <h2 id="code-title">Room code</h2>
        <p className="lv-code num" aria-label={view.code.split("").join(" ")}>
          {view.code.split("").map((c, i) => (
            <span key={i} aria-hidden="true">
              {c}
            </span>
          ))}
        </p>
        {link && (
          <div className="lv-invite__qr">
            <QrCode text={link} label={`QR code to join room ${view.code.split("").join(" ")}`} />
            Scan with a phone camera to join
          </div>
        )}
        <p>
          {link ? "Or open the Arena and type the code, or go to this address:" : "Others open the Arena and type this code."}
          {link && <b className="lv-link">{link.replace(/^https?:\/\//, "")}</b>}
        </p>
        <button type="button" className="lv-btn lv-btn--quiet lv-btn--sm" onClick={() => void copy()}>
          {copied ? <Check size={16} weight="bold" aria-hidden="true" /> : <Copy size={16} weight="bold" aria-hidden="true" />}
          {copied ? "Copied" : link ? "Copy the link" : "Copy the code"}
        </button>
        {mine?.host && (
          <a className="lv-btn lv-btn--quiet lv-btn--sm" href={`/arena/live/${view.code}/screen`} target="_blank" rel="opener">
            <ProjectorScreen size={16} weight="bold" aria-hidden="true" /> Show on the big screen
          </a>
        )}
        {view.screen && <SoundHint />}
      </section>

      <section className="lv-teams" aria-label="Teams">
        <div className="lv-teams__head">
          <h2 className="num">
            {view.players.length} {view.players.length === 1 ? "player" : "players"} <small>up to {MAX_PLAYERS}</small>
          </h2>
          {view.leading && (
            <div className="lv-tools">
              <span className="lv-stepper" role="group" aria-label="How many teams">
                <button type="button" aria-label="One team fewer" disabled={view.teamCount <= 2} onClick={() => void act({ do: "teams", count: view.teamCount - 1 })}>
                  <Minus size={14} weight="bold" aria-hidden="true" />
                </button>
                <b className="num">{view.teamCount} teams</b>
                <button type="button" aria-label="One team more" disabled={view.teamCount >= 4} onClick={() => void act({ do: "teams", count: view.teamCount + 1 })}>
                  <Plus size={14} weight="bold" aria-hidden="true" />
                </button>
              </span>
              <button type="button" className="lv-btn lv-btn--quiet lv-btn--sm" onClick={() => void act({ do: "shuffle" })}>
                <Shuffle size={16} weight="bold" aria-hidden="true" /> Shuffle
              </button>
            </div>
          )}
        </div>
        <div className="lv-teams__grid" data-count={view.teamCount}>
          {teams.map((t) => {
            const crew = view.players.filter((p) => p.team === t);
            return (
              <div key={t} className="lv-team" data-team={t} data-mine={t === view.myTeam || undefined}>
                <h3>
                  {meta.teams[t]} <span className="num">{crew.length}</span>
                </h3>
                <ul>
                  {crew.map((p) => (
                    <li key={p.id} data-away={p.away || undefined}>
                      {p.computer && <Desktop size={15} weight="bold" aria-label="Computer player" />}
                      <span>{p.name}</span>
                      {p.id === view.me && <small>you</small>}
                      {p.host && p.id !== view.me && <small>host</small>}
                      {view.leading && p.id !== view.me && (
                        <button type="button" aria-label={`Remove ${p.name}`} onClick={() => void act({ do: "remove", player: p.id })}>
                          <X size={13} weight="bold" aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                <div className="lv-team__foot">
                  {t !== view.myTeam && (
                    <button type="button" className="lv-btn lv-btn--sm" onClick={() => void act({ do: "team", team: t })}>
                      Join {meta.teams[t]}
                    </button>
                  )}
                  {view.leading && (
                    <button type="button" className="lv-btn lv-btn--quiet lv-btn--sm" onClick={() => void act({ do: "add-bot", team: t, level })}>
                      <Plus size={14} weight="bold" aria-hidden="true" /> Computer
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="lv-start" aria-label="Start">
        <p className="lv-you">
          You are <b>{mine?.name}</b>
          <button type="button" onClick={() => void act({ do: "rename" })}>
            Another name
          </button>
        </p>
        {view.leading ? (
          <>
            <label>
              World
              <select value={view.world} onChange={(e) => void act({ do: "world", world: e.target.value as (typeof WORLD_IDS)[number] })}>
                {WORLD_IDS.map((id) => (
                  <option key={id} value={id}>
                    {WORLDS[id].name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Computers
              <select value={level} onChange={(e) => setLevel(e.target.value as BotLevel)}>
                {LEVELS.map(([id, words]) => (
                  <option key={id} value={id}>
                    {words}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="lv-btn lv-btn--lg" disabled={empty} onClick={() => void act({ do: "start" })}>
              <Play size={20} weight="fill" aria-hidden="true" /> Start the game
            </button>
            {empty && <small>Every team needs at least one player or computer.</small>}
          </>
        ) : (
          <p className="lv-wait" role="status">
            Waiting for {view.players.find((p) => p.host)?.name ?? "the host"} to start
          </p>
        )}
      </section>
    </div>
  );
}
