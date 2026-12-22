"use client";

import { useMemo, useState } from "react";
import { LockSimple } from "@phosphor-icons/react";
import type { SubjectMap } from "@/lib/server/arena/maps";
import { SoundButton } from "@/features/arena-sound/sound-button";
import { useWorldSound } from "@/features/arena-sound/use-world-sound";
import { CityCard } from "./city-card";
import { NightMap } from "./night-map";

interface Props {
  maps: SubjectMap[];
  /** Subjects the student takes come first; the rest sit behind "More". */
  mine: number;
  initialSubject?: string;
  initialTopic?: string;
}

/** The next city to win: the one asked for, else the first along the line that is not fully lit. */
function pick(map: SubjectMap, wanted?: string): string {
  const open = map.cities.filter((c) => c.open);
  return (open.find((c) => c.topicId === wanted || c.topicSlug === wanted) ?? open.find((c) => c.light < 100) ?? open[0])!.topicId;
}

export function BlackoutHub({ maps, mine, initialSubject, initialTopic }: Props) {
  const first = Math.max(0, maps.findIndex((m) => m.slug === initialSubject || m.id === initialSubject));
  useWorldSound("blackout");
  const [at, setAt] = useState(first);
  const map = maps[at]!;
  const [topicId, setTopicId] = useState(() => pick(map, initialTopic));
  const [showAll, setShowAll] = useState(first >= mine);
  const open = useMemo(() => map.cities.filter((c) => c.open), [map]);
  const node = open.find((c) => c.topicId === topicId) ?? open[0]!;
  const restored = open.filter((c) => c.light >= 100).length;

  function choose(index: number) {
    setAt(index);
    setTopicId(pick(maps[index]!));
  }

  return (
    <>
      <header className="bo-head">
        <div className="bo-head__title">
          <h1>Bring back the light</h1>
          <p>Blackout has taken the country. Every topic is a city: win it back, and it stays lit.</p>
        </div>
        <dl className="bo-head__stats">
          <div>
            <dt>{map.name} map</dt>
            <dd className="num">
              {map.percent}
              <small>% lit</small>
            </dd>
          </div>
          <div>
            <dt>Cities restored</dt>
            <dd className="num">
              {restored}
              <small> of {open.length}</small>
            </dd>
          </div>
          <div>
            <dt>
              Your rating <LockSimple size={11} weight="bold" aria-label="Only you see this" />
            </dt>
            <dd className="num">{map.rating ? map.rating.rating : <small>First battle sets it</small>}</dd>
          </div>
        </dl>
        <SoundButton className="btn btn--ghost btn--sm" />
      </header>

      <div className="bo-subjects" role="group" aria-label="Subject">
        {maps.slice(0, showAll ? undefined : mine).map((m, i) => (
          <button key={m.id} type="button" className="bo-chip" aria-pressed={i === at} onClick={() => choose(i)}>
            {m.name}
            {m.percent > 0 && <span className="num">{m.percent}%</span>}
          </button>
        ))}
        {!showAll && maps.length > mine && (
          <button type="button" className="bo-chip bo-chip--more" onClick={() => setShowAll(true)}>
            More subjects
          </button>
        )}
      </div>

      <div className="bo-field">
        <NightMap cities={map.cities} selected={node.topicId} onSelect={setTopicId} />
        <CityCard node={node} subjectId={map.id} />
      </div>

      <section className="bo-list" aria-labelledby="cities-title">
        <h2 id="cities-title">{map.name}, city by city</h2>
        <ol>
          {open.map((c) => (
            <li key={c.topicId}>
              <button type="button" aria-pressed={c.topicId === node.topicId} data-lit={c.light >= 100 || undefined} onClick={() => setTopicId(c.topicId)}>
                <span className="bo-list__name">
                  <b>{c.topicName}</b>
                  <small>{c.city.name}</small>
                </span>
                <span className="bo-list__light num">{c.light >= 100 ? "Lit" : c.light > 0 ? `${c.light}%` : "Dark"}</span>
                <span className="bo-meter" aria-hidden="true">
                  <i style={{ width: `${c.light}%` }} />
                </span>
              </button>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
