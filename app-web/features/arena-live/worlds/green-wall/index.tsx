"use client";

import { noise, tone } from "@/features/arena/scene/sound";
import { WORLDS } from "../meta";
import type { WorldUi } from "../ui";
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
  sound: (e, view) => {
    const mine = e.team === view.myTeam;
    if (e.kind === "plant" || e.kind === "take" || e.kind === "mend") {
      // Soil, then a few soft notes going up.
      noise(0, 0.12, mine ? 0.35 : 0.08, "lowpass", 700, 200);
      if (mine) [392, 494, 587, 784].slice(0, e.value === 2 ? 2 : 4).forEach((f, i) => tone(f, 0.05 + i * 0.07, 0.4, 0.15, "triangle"));
    } else if (e.kind === "trample") [0, 0.11, 0.22].forEach((at) => noise(at, 0.09, mine || e.target === view.myTeam ? 0.4 : 0.1, "lowpass", 380, 110));
    else if (e.kind === "wind") noise(0, 2.2, 0.3, "bandpass", 300, 900, 1.2);
    else if (e.kind === "storm") {
      noise(0, 5, 0.75, "bandpass", 260, 700, 1.4);
      noise(0.4, 4, 0.5, "lowpass", 300, 90, 1);
    } else if (e.kind === "lead" && mine) [440, 554, 659].forEach((f, i) => tone(f, i * 0.09, 0.4, 0.17, "triangle"));
    else if (e.kind === "over") [294, 370, 440, 587, 740, 880].forEach((f, i) => tone(f, i * 0.12, 1.4, 0.18, "triangle"));
  },
};
