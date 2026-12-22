import type { Vec } from "@/lib/domain/board/types";
import type { BoardStore } from "../engine/board";
import type { Ctx, Scene } from "../engine/scene";

/** A pointer at a moment: where on the paper, where on the screen, how hard. */
export interface Press {
  p: Vec;
  s: Vec;
  pressure: number;
  /** "mouse", "touch" or "pen". */
  by: string;
  shift: boolean;
}

/**
 * What a tool does with the pointer. A tool keeps what it is in the middle of to itself and shows it on the live
 * layer; it touches the board only through `commit` (a step to undo) or `preview` (a drag not finished yet).
 */
export interface Tool {
  cursor: string;
  down?(board: BoardStore, at: Press): void;
  move?(board: BoardStore, at: Press): void;
  up?(board: BoardStore, at: Press): void;
  hover?(board: BoardStore, at: Press | null): void;
  /** Escape, a second finger, or the tool being put down. */
  cancel?(board: BoardStore): void;
  paint?(ctx: Ctx, scene: Scene, board: BoardStore): void;
  /** One line on what to do next. */
  hint(board: BoardStore): string;
}
