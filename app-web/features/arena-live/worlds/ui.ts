import type { ComponentType } from "react";
import type { LiveEvent } from "@/lib/domain/arena-live/types";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import type { MakeScene } from "../stage/types";

export interface ChoiceProps {
  view: LiveView;
  choose: (value: string) => void;
  /** Between questions: this is the moment to choose. */
  open: boolean;
}

/** One world's screens. The room, the question and the clock are shared; everything here is the world's own. */
export interface WorldUi {
  scene: MakeScene;
  /** The world's colour tokens, by the names its scene uses. Team colours are added for it. */
  tokens: Record<string, string>;
  /** Standings over the scene, in the world's own form. */
  Hud: ComponentType<{ view: LiveView; now: number }>;
  /** What the player decides, shown with the question. */
  Choice?: ComponentType<ChoiceProps>;
  /** Keys that choose, besides the answer keys A to D. */
  keys?: (key: string, view: LiveView) => string | null;
  /** The ending in this world's words. `won` includes a shared win. */
  ending: (view: LiveView, won: boolean) => { shout: string; line: string };
  /** Extra tension for the music, 0 to 1, for a reason only this world knows (a full net, an eclipse). */
  tension?: (view: LiveView) => number;
  /** Sounds for what happens in this world, played with `cue` from features/arena-sound. */
  sound?: (e: LiveEvent, view: LiveView) => void;
}
