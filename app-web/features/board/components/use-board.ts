import { useSyncExternalStore } from "react";
import type { BoardState, BoardStore } from "../engine/board";

/** The part of the board a component shows. Pick values that stay the same object until they change. */
export function useBoard<T>(board: BoardStore, pick: (state: BoardState) => T): T {
  return useSyncExternalStore(
    board.subscribe,
    () => pick(board.state),
    () => pick(board.state),
  );
}
