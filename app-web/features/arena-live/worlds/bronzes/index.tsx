"use client";

import { cue } from "@/features/arena-sound/player";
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
  tension: (view) => {
    const mine = (view.game as BronzesGame | null)?.dives[view.myTeam];
    return mine ? Math.min(0.2, mine.net.length * 0.05) : 0;
  },
  sound: (e, view) => {
    const mine = e.team === view.myTeam;
    const gain = mine ? 1 : 0.28;
    if (e.kind === "lift") cue("lift", { after: 0.5, gain });
    else if (e.kind === "taken") cue("wake", { gain: mine ? 1 : 0.6, big: true });
    else if (e.kind === "stirs") cue("stirs", { gain: mine ? 1 : 0.4 });
    else if (e.kind === "home") cue("home", { gain, after: 0.6, big: mine });
    else if (e.kind === "deeper") cue("deeper", { gain });
    else if (e.kind === "last") cue("last", { big: true });
  },
};
