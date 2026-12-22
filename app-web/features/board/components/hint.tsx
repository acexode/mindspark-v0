"use client";

import type { RefObject } from "react";
import type { BoardStore } from "../engine/board";
import type { Pointers } from "../engine/pointers";
import { useBoard } from "./use-board";

/** What to do next with the thing in hand, in one line at the top of the sheet. */
export function Hint({ board, pointers }: { board: BoardStore; pointers: RefObject<Pointers | null> }) {
  // Listens to the whole board: a tool's hint moves on with each press.
  useBoard(board, (s) => s);
  const text = pointers.current?.tool.hint(board);
  return text ? <p className="bd-hint">{text}</p> : null;
}
