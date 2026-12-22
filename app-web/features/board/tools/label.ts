import { itemAt } from "@/lib/domain/board/edit";
import { TEXT_PX } from "../engine/board";
import type { Tool } from "./tool";

/** Text and maths: tap where it goes, or tap one already there to change it. The typing itself is ordinary HTML. */
export function labelTool(kind: "text" | "maths"): Tool {
  return {
    cursor: "text",
    hint: () => (kind === "text" ? "Tap where the words go." : "Tap where the maths goes."),
    up(board, at) {
      const { doc, weight } = board.state;
      const hit = itemAt(doc.items, at.p, board.px(6));
      if (hit && (hit.k === "text" || hit.k === "maths") && hit.k === kind) {
        board.set({ editing: { k: kind, id: hit.id, at: hit.at, text: hit.text, size: hit.size } });
        return;
      }
      const size = board.px(TEXT_PX[weight]);
      board.set({ editing: { k: kind, at: { x: at.p.x, y: at.p.y + size * 0.6 }, text: "", size } });
    },
  };
}
