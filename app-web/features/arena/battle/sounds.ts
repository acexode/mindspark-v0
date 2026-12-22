import { cue, endingSound } from "@/features/arena-sound/player";

/** What a battle with Blackout sounds like, by what happened. */
export const play = {
  /** Your answer lit something. */
  lightsOn: (amount = 1) => cue("lights", { gain: amount > 1 ? 1 : 0.85 }),
  /** Blackout struck. */
  thunder: () => cue("strike", { big: true }),
  /** The storm takes the city, at the start. */
  powerCut: () => cue("cut", { big: true }),
  shield: () => cue("shield"),
  charge: () => cue("charge", { after: 0.5 }),
  tick: () => cue("tick"),
  wrong: () => cue("wrong"),
  ending: (won: boolean) => endingSound(won),
};
