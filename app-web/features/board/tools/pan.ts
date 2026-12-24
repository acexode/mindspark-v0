import type { Vec } from "@/lib/domain/board/types";
import { pan } from "@/lib/domain/board/view";
import type { Tool } from "./tool";

export function panTool(): Tool {
  let last: Vec | null = null;
  return {
    cursor: "grab",
    hint: () => "Drag to move the paper. Pinch, or hold Ctrl and scroll, to zoom.",
    down: (_board, at) => void (last = at.s),
    move(board, at) {
      if (last) board.set({ view: pan(board.state.view, at.s.x - last.x, at.s.y - last.y) });
      last = at.s;
    },
    up: () => void (last = null),
    cancel: () => void (last = null),
  };
}
