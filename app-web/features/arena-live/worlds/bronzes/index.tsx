"use client";

import { noise, tone } from "@/features/arena/scene/sound";
import { canVote, isLastDive, type BronzesGame } from "@/lib/domain/arena-live/worlds/bronzes";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import { WORLDS } from "../meta";
import type { WorldUi } from "../ui";
import { Soundings } from "./hud";
import { BronzesScene } from "./scene";
import { TOKENS } from "./tokens";
import { CrewVote, KEYS } from "./vote";

const { teams } = WORLDS.bronzes;

function voteKey(key: string, view: LiveView): string | null {
  const vote = KEYS[key];
  const dive = (view.game as BronzesGame | null)?.dives[view.myTeam];
  return vote && dive && view.round?.phase === "reveal" && !isLastDive(view.round) && canVote(dive, vote) ? vote : null;
}

function ending(view: LiveView, won: boolean): { shout: string; line: string } {
  const best = view.winners?.[0] ?? 0;
  const [most, mine] = [view.scores[best]?.score ?? 0, view.scores[view.myTeam]?.score ?? 0];
  if (most === 0) return { shout: "She kept them all", line: "Nothing came home tonight. The boats are still here, and so is she." };
  if (won && (view.winners?.length ?? 0) > 1) return { shout: "Home, side by side", line: `The same weight of bronze in each boat: ${most}. The palace has room for all of it.` };
  if (won) return { shout: "You brought them home", line: `${most} worth of bronzes, more than any other boat. There will be drums at the palace tonight.` };
  return { shout: `${teams[best]} brought the most home`, line: mine ? `Theirs is worth ${most} and yours ${mine}. Every piece you sent up is safe for good.` : `Theirs is worth ${most}. She has yours, and she is not going anywhere.` };
}

export const bronzesUi: WorldUi = {
  scene: (setup) => new BronzesScene(setup),
  tokens: TOKENS,
  Hud: Soundings,
  Choice: CrewVote,
  keys: voteKey,
  ending,
  sound: (e, view) => {
    const mine = e.team === view.myTeam;
    const v = mine ? 1 : 0.35;
    if (e.kind === "lift") {
      // Bronze, struck softly under water.
      [330, 495, 831].forEach((f, i) => tone(f, 0.5 + i * 0.04, 1.5 - i * 0.3, 0.2 * v, "sine"));
      noise(0.9, 0.5, 0.14 * v, "bandpass", 500, 1_400);
    } else if (e.kind === "taken") {
      tone(62, 0, 2.6, 0.6 * v, "sawtooth", 34);
      tone(93, 0.15, 2.2, 0.3 * v, "sine", 41);
      noise(0.5, 1.9, 0.5 * v, "lowpass", 320, 60, 0.5);
    } else if (e.kind === "stirs") tone(70, 0, 1.6, 0.35 * v, "sine", 48);
    else if (e.kind === "home") {
      for (let i = 0; i < 9; i++) tone(300 + i * 70, i * 0.23, 0.12, 0.09 * v, "sine", 420 + i * 90);
      [392, 494, 587, 784].forEach((f, i) => tone(f, 2.5 + i * 0.09, 1.2, 0.2 * v, "triangle"));
    } else if (e.kind === "deeper" && mine) tone(880, 0, 1.3, 0.16, "sine", 860);
    else if (e.kind === "last") [196, 196, 262].forEach((f, i) => tone(f, i * 0.28, 0.5, 0.24, "triangle"));
    else if (e.kind === "over") [262, 330, 392, 523, 659].forEach((f, i) => tone(f, i * 0.12, 1.6, 0.2, "triangle"));
  },
};
