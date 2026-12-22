"use client";

import { cue } from "@/features/arena-sound/player";
import { WORLDS } from "../meta";
import { isOurs, listed, type WorldUi } from "../ui";
import { Aim } from "./choice";
import { Skyline } from "./hud";
import { GreenWallScene } from "./scene";

const { teams } = WORLDS["green-wall"];

export const greenWallUi: WorldUi = {
  scene: (setup) => new GreenWallScene(setup),
  tokens: {
    sky: "--gw-sky", noon: "--gw-noon", dust: "--gw-dust", shade: "--gw-shade", stone: "--gw-stone", soil: "--gw-soil",
    sand1: "--gw-sand-1", sand2: "--gw-sand-2", sand3: "--gw-sand-3", sand4: "--gw-sand-4",
    leaf1: "--gw-leaf-1", leaf2: "--gw-leaf-2", leaf3: "--gw-leaf-3", water: "--gw-water", deep: "--gw-deep",
    flame: "--gw-flame", jacaranda: "--gw-jacaranda", moringa: "--gw-moringa", baobab: "--gw-baobab",
  },
  Hud: Skyline,
  Choice: Aim,
  ending: (view, won) => {
    const best = view.winners?.[0] ?? 0;
    const second = Math.max(0, ...view.scores.filter((_, i) => i !== best).map((s) => s.score));
    const by = (view.scores[best]?.score ?? 0) - second;
    if (won && (view.winners?.length ?? 1) > 1) return { shout: "Two names, one forest", line: "You finished level, to the very patch. The forest will carry both villages’ names." };
    if (won) return { shout: "The forest has your name", line: by === 1 ? "One patch was the difference. The desert has stopped at your trees." : `You held ${by} patches more than anyone. The desert has stopped at your trees.` };
    return { shout: `The forest is called ${teams[best]}`, line: by <= 3 ? "It came down to a few patches. The desert has stopped, and some of the shade is yours." : "They planted the most this time. The desert has stopped, and some of the shade is yours." };
  },
  verdict: (view) => {
    const first = view.winners ?? [0];
    if (first.length > 1) return { shout: `One forest, ${first.length === 2 ? "two" : "many"} names`, line: `${listed(first.map((t) => teams[t]!))} finished level, to the very patch. The desert has stopped at their trees.` };
    const by = (view.scores[first[0]!]?.score ?? 0) - Math.max(0, ...view.scores.filter((_, i) => i !== first[0]).map((s) => s.score));
    return { shout: `The forest is called ${teams[first[0]!]}`, line: by === 1 ? "One patch was the difference. The desert has stopped, and there is shade for every village." : `They held ${by} patches more than anyone. The desert has stopped, and there is shade for every village.` };
  },
  sound: (e, view) => {
    const mine = isOurs(view, e.team);
    const gain = mine ? 1 : 0.16;
    if (e.kind === "plant" || e.kind === "mend") cue("plant", { gain });
    else if (e.kind === "take") cue("take", { gain: mine ? 1 : e.target === view.myTeam ? 0.7 : 0.16 });
    else if (e.kind === "trample") cue("trample", { gain: mine || e.target === view.myTeam ? 1 : 0.16 });
    else if (e.kind === "wind") cue("wind");
    else if (e.kind === "storm") cue("storm", { big: true });
  },
};
