import type { LiveEvent } from "@/lib/domain/arena-live/types";
import type { LiveView } from "@/lib/domain/arena-live/live-view";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Ctx = CanvasRenderingContext2D;
export type Palette = Record<string, string>;

export interface Frame {
  w: number;
  h: number;
  /** The part of the canvas nothing else covers: what matters belongs in here. The rest is scenery. */
  focus: Rect;
  /** Canvas pixels per CSS pixel, for sprites made once. */
  scale: number;
  /** How much bigger words in the picture are than on a player's own screen: a big screen is read from across a room. */
  type: number;
}

/**
 * One world, drawn. The stage owns the canvas, its size and the frame loop; a scene only keeps its own moving parts.
 * It must cope with `view.game` being null (the lobby: show who is here, ready to go) and with any number of teams
 * from two to four. Everything it shows is also said in words elsewhere.
 */
export interface StageScene {
  /** Called first, and again whenever the size changes: paint anything that does not move into sprites here. */
  resize(frame: Frame): void;
  update(view: LiveView): void;
  /** Something happened since the last view. Never called for things from before the page was opened. */
  event(e: LiveEvent, view: LiveView): void;
  /** `now` is the server's clock. */
  step(dt: number, now: number): void;
  draw(ctx: Ctx): void;
  /** No movement wanted: put everything where it ends up, at once. */
  settle(now: number): void;
  /** What is under the pointer, for worlds you can click. */
  pick?(x: number, y: number): string | null;
  hover?(spot: string | null): void;
}

export interface SceneSetup {
  palette: Palette;
  view: LiveView;
  still: boolean;
  /** A poster has no words over it and nobody playing. */
  poster: boolean;
}

export type MakeScene = (setup: SceneSetup) => StageScene;
