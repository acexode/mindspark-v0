"use client";

import { cue } from "@/features/arena-sound/player";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { CITIES, isEclipse, targetOf, type SkyGame } from "@/lib/domain/arena-live/worlds/sky-cities";
import { isWatching } from "@/lib/domain/arena-live/screen";
import { isOurs, listed, type WorldUi } from "../ui";
import { SkyHud } from "./hud";
import { KEYS, Posts } from "./posts";
import { SkyScene } from "./scene";
import { actsOf, endOf, FIRE } from "./timeline";

/** In a beam's recording, the moment it is let go: lined up with the picture. */
const BEAM_LEAVES = 0.6;

/** The round as sound, on the same clock as the picture. */
function playRound(view: LiveView): void {
  const last = (view.game as SkyGame | null)?.last;
  if (!last) return;
  if (last.shields.some((s) => s > 0)) cue("raise");
  for (const act of actsOf(last)) {
    const at = act.from / 1000;
    if (act.kind === "beams") {
      const long = (act.until - act.from) / 1000;
      const near = isOurs(view, act.team) || last.beams.some((b) => b.from === act.team && b.to === view.myTeam);
      const pan = act.team % 2 ? 0.45 : -0.45;
      const leaves = at + long * FIRE.leave;
      cue("beam", { after: Math.max(0, leaves - BEAM_LEAVES), from: Math.max(0, BEAM_LEAVES - leaves), gain: near ? 1 : 0.5, pan, big: near });
      if (last.beams.some((b) => b.from === act.team && b.held > 0)) cue("shield", { after: at + long * FIRE.land, gain: near ? 0.9 : 0.45, pan: -pan });
    } else if (act.kind === "mend" && (isWatching(view) || (last.mends[view.myTeam] ?? 0) + (last.kept[view.myTeam] ?? 0) > 0)) cue("mend", { after: at });
  }
}

/** When a round's film has been played: a city's fate is heard then, not before. */
const filmEnds = (view: LiveView) => {
  const last = (view.game as SkyGame | null)?.last;
  return last ? Math.max(0, endOf(actsOf(last)) / 1000 - 0.7) : 0;
};

export const skyCitiesUi: WorldUi = {
  scene: (setup) => new SkyScene(setup),
  tokens: {
    space1: "--sc-space-1", space2: "--sc-space-2", space3: "--sc-space-3", nebula1: "--sc-nebula-1", nebula2: "--sc-nebula-2", nebula3: "--sc-nebula-3",
    sun: "--sc-sun", sun2: "--sc-sun-2", ember: "--sc-ember", earth: "--sc-earth", earth2: "--sc-earth-2", land: "--sc-land",
    hull1: "--sc-hull-1", hull2: "--sc-hull-2", hull3: "--sc-hull-3", window: "--sc-window", shield: "--sc-shield", spark: "--sc-spark",
    clay1: "--sc-clay-1", clay2: "--sc-clay-2", clay3: "--sc-clay-3", mud1: "--sc-mud-1", mud2: "--sc-mud-2", mud3: "--sc-mud-3",
    thatch1: "--sc-thatch-1", thatch2: "--sc-thatch-2", thatch3: "--sc-thatch-3", wood1: "--sc-wood-1", wood2: "--sc-wood-2",
    glass1: "--sc-glass-1", glass2: "--sc-glass-2", glass3: "--sc-glass-3", lagoon: "--sc-lagoon", leaf1: "--sc-leaf-1", leaf2: "--sc-leaf-2", taxi: "--sc-taxi",
  },
  Hud: SkyHud,
  Choice: Posts,
  keys: (key, view) => {
    const post = KEYS[key];
    const target = targetOf(post);
    if (!post || !view.round) return null;
    if (target !== null && (target === view.myTeam || target >= view.teamCount)) return null;
    // Once an answer is in, the post it powers is fixed, so the key does nothing rather than complain.
    return view.round.phase === "question" && view.reveal ? null : post;
  },
  ending: (view, won) => {
    const winners = view.winners ?? [];
    const names = winners.map((t) => CITIES[t]!);
    const level = listed(names);
    const best = view.scores[winners[0] ?? 0]?.score ?? 0;
    if (won && winners.length > 1) return { shout: "You will share the new sun", line: `${level} finished level on ${best}. There is just light enough to go round.` };
    if (won) return { shout: "The new sun is yours", line: `The old one went out with ${names[0]} shining brightest, on ${best}. It will be morning here for a very long time.` };
    if (winners.length > 1) return { shout: `${level} share the new sun`, line: "They finished level, and brighter than anyone. Your windows are still lit. Ask for another night." };
    return { shout: `The new sun goes to ${names[0]}`, line: `They were shining brightest when the old one went out, on ${best}. Your city is still up here, and there will be another night.` };
  },
  verdict: (view) => {
    const names = (view.winners ?? [0]).map((t) => CITIES[t]!);
    const best = view.scores[view.winners?.[0] ?? 0]?.score ?? 0;
    if (names.length > 1) return { shout: `${listed(names)} share the new sun`, line: `They finished level on ${best}. There is just light enough to go round.` };
    return { shout: `The new sun goes to ${names[0]}`, line: `They were shining brightest when the old one went out, on ${best}. It will be morning there for a very long time.` };
  },
  tension: (view) => (view.round && isEclipse(view.round.index) ? 0.25 : 0),
  sound: (e, view) => {
    const mine = isOurs(view, e.team);
    if (e.kind === "settled") playRound(view);
    else if (e.kind === "dark") cue("dark", { after: filmEnds(view), gain: mine ? 1 : 0.55, big: mine });
    else if (e.kind === "relit") cue("relit", { after: filmEnds(view), gain: mine ? 1 : 0.5 });
  },
};
