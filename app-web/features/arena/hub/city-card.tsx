"use client";

import { Lightning, Timer, UsersThree } from "@phosphor-icons/react";
import { StartButton } from "@/features/arena/components/start-button";
import { ratingBand } from "@/lib/domain/arena/rating";
import { formatClock } from "@/lib/domain/arena/timing";
import type { CityNode } from "@/lib/server/arena/maps";
import { CityStage } from "../scene/city-stage";

/** The chosen city: how it looks tonight, the topic behind it, and the ways to play it. */
export function CityCard({ node, subjectId }: { node: CityNode; subjectId: string }) {
  const { city, light, topicName } = node;
  const restored = light >= 100;
  const request = { subjectId, topicId: node.topicId };
  return (
    <article className="bo-card" aria-labelledby="city-title">
      <div className="bo-card__view">
        <CityStage key={`${city.id}-${light}`} cityId={city.id} horizon={0.8} moon={false} front={restored ? 1.08 : 0.04 + (light / 100) * 0.7} storm={restored ? 0 : 1} className="bo-card__canvas" />
        <div className="bo-card__place">
          <b>{city.name}</b>
          <span>{city.landmark}</span>
        </div>
      </div>
      <div className="bo-card__body">
        <h2 id="city-title">{topicName}</h2>
        <div className="bo-meter" role="img" aria-label={`${city.name} is ${light}% lit`}>
          <i style={{ width: `${light}%` }} />
        </div>
        <p className="bo-card__state">
          {restored ? (
            <>
              <b>Power restored.</b> {node.wins} {node.wins === 1 ? "win" : "wins"} here. The light stays whatever happens next.
            </>
          ) : light > 0 ? (
            <>
              <b className="num">{light}% lit.</b> Win to bring back the rest.
            </>
          ) : (
            <>
              <b>In the dark.</b> Two good wins bring the power back.
            </>
          )}
        </p>
        <StartButton
          request={{ mode: "duel", ...request }}
          variant="primary"
          size="lg"
          label={
            <>
              <Lightning size={20} weight="fill" aria-hidden="true" />
              {restored ? `Defend ${city.name}` : `Fight for ${city.name}`}
            </>
          }
        />
        <p className="bo-card__pitch">
          Blackout here: <b className="num">{node.pitch}</b> {ratingBand(node.pitch).toLowerCase()}, set to your level
        </p>
        <div className="bo-card__more">
          <StartButton
            request={{ mode: "versus", ...request }}
            variant="secondary"
            label={
              <>
                <UsersThree size={18} weight="bold" aria-hidden="true" /> Two players
              </>
            }
          />
          <StartButton
            request={{ mode: "best", ...request }}
            variant="secondary"
            label={
              <>
                <Timer size={18} weight="bold" aria-hidden="true" /> Solo run
              </>
            }
          />
        </div>
        {node.best && (
          <p className="bo-card__best num">
            Your best solo run: {node.best.score}/{node.best.total} in {formatClock(node.best.ms)}
          </p>
        )}
      </div>
    </article>
  );
}
