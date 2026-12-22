"use client";

import { noise, tone } from "@/features/arena/scene/sound";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { CITIES, targetOf, type SkyGame } from "@/lib/domain/arena-live/worlds/sky-cities";
import type { WorldUi } from "../ui";
import { SkyHud } from "./hud";
import { KEYS, Posts } from "./posts";
import { SkyScene } from "./scene";
import { actsOf, FIRE } from "./timeline";

/** The round as sound, on the same clock as the picture. */
function playRound(view: LiveView): void {
  const last = (view.game as SkyGame | null)?.last;
  if (!last) return;
  const acts = actsOf(last);
  if (last.shields.some((s) => s > 0)) {
    tone(180, 0, 0.9, 0.22, "sine", 540);
    noise(0, 0.8, 0.12, "bandpass", 500, 2_600, 0.4);
  }
  for (const act of acts) {
    const at = act.from / 1000;
    if (act.kind === "beams") {
      const [long, near] = [(act.until - act.from) / 1000, act.team === view.myTeam || last.beams.some((b) => b.from === act.team && b.to === view.myTeam)];
      const loud = near ? 0.3 : 0.16;
      tone(110, at, long * FIRE.leave + 0.05, loud * 0.8, "sawtooth", 440);
      tone(880, at + long * FIRE.leave, 0.5, loud, "sawtooth", 170);
      noise(at + long * FIRE.land, 0.5, loud * 1.3, "lowpass", 1_600, 90);
      if (last.beams.some((b) => b.from === act.team && b.held > 0)) [1_320, 1_760].forEach((f, i) => tone(f, at + long * FIRE.land + i * 0.05, 0.6, 0.12, "sine"));
    } else if (act.kind === "mend" && (last.mends[view.myTeam] ?? 0) + (last.kept[view.myTeam] ?? 0) > 0) [392, 494, 587, 784].forEach((f, i) => tone(f, at + 0.15 + i * 0.11, 0.5, 0.14, "triangle"));
  }
}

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
    const level = names.length > 2 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names.join(" and ");
    const best = view.scores[winners[0] ?? 0]?.score ?? 0;
    if (won && winners.length > 1) return { shout: "You will share the new sun", line: `${level} finished level on ${best}. There is just light enough to go round.` };
    if (won) return { shout: "The new sun is yours", line: `The old one went out with ${names[0]} shining brightest, on ${best}. It will be morning here for a very long time.` };
    if (winners.length > 1) return { shout: `${level} share the new sun`, line: "They finished level, and brighter than anyone. Your windows are still lit. Ask for another night." };
    return { shout: `The new sun goes to ${names[0]}`, line: `They were shining brightest when the old one went out, on ${best}. Your city is still up here, and there will be another night.` };
  },
  sound: (e, view) => {
    if (e.kind === "settled") playRound(view);
    else if (e.kind === "dark") tone(220, 4, 1.4, e.team === view.myTeam ? 0.4 : 0.2, "sawtooth", 32);
    else if (e.kind === "relit") [523, 659, 988].forEach((f, i) => tone(f, 4 + i * 0.09, 0.6, 0.16, "triangle"));
    else if (e.kind === "over") [196, 294, 392, 494, 587, 784].forEach((f, i) => tone(f, i * 0.16, 2.2 - i * 0.1, 0.17, "triangle"));
  },
};
