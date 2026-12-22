import { boxOfAll, itemAt, itemsIn, moveItems, resizeItems, type Corner } from "@/lib/domain/board/edit";
import type { BoardDoc, Vec } from "@/lib/domain/board/types";
import { toScreen, type Box } from "@/lib/domain/board/view";
import type { BoardStore } from "../engine/board";
import { toPixelSpace, type Scene } from "../engine/scene";
import type { Tool } from "./tool";

const PAD = 7;
const CORNERS: readonly Corner[] = ["nw", "ne", "se", "sw"];

export function pickedBox(board: BoardStore): Box | null {
  const { doc, picked } = board.state;
  return picked.size ? boxOfAll(doc.items.filter((i) => picked.has(i.id))) : null;
}

function frame(board: Pick<Scene, "view" | "size">, box: Box) {
  const a = toScreen(board.view, board.size, { x: box.minX, y: box.maxY });
  const b = toScreen(board.view, board.size, { x: box.maxX, y: box.minY });
  return { x: a.x - PAD, y: a.y - PAD, w: b.x - a.x + PAD * 2, h: b.y - a.y + PAD * 2 };
}

const cornerAt = (f: ReturnType<typeof frame>, c: Corner): Vec => ({ x: c.endsWith("w") ? f.x : f.x + f.w, y: c.startsWith("n") ? f.y : f.y + f.h });

type Doing = { kind: "move"; from: Vec; before: BoardDoc } | { kind: "size"; corner: Corner; box: Box; before: BoardDoc } | { kind: "box"; from: Vec; to: Vec };

/** Tap to pick, drag to move, a corner to size, a drag on bare paper to pick everything inside. */
export function selectTool(): Tool {
  let doing: Doing | null = null;
  return {
    cursor: "default",
    hint: (board) => (board.state.picked.size ? "Drag to move, pull a corner to size, Delete to remove." : "Tap something to pick it, or drag a box round several."),
    down(board, at) {
      const { doc, picked, view, size } = board.state;
      const box = pickedBox(board);
      if (box) {
        const f = frame({ view, size }, box);
        const corner = CORNERS.find((c) => Math.hypot(cornerAt(f, c).x - at.s.x, cornerAt(f, c).y - at.s.y) < (at.by === "mouse" ? 11 : 20));
        if (corner) {
          doing = { kind: "size", corner, box, before: doc };
          return;
        }
      }
      const hit = itemAt(doc.items, at.p, board.px(at.by === "mouse" ? 7 : 13));
      const inside = box && at.p.x >= box.minX && at.p.x <= box.maxX && at.p.y >= box.minY && at.p.y <= box.maxY;
      if (!hit && !(inside && picked.size > 1)) {
        doing = { kind: "box", from: at.p, to: at.p };
        if (!at.shift) board.set({ picked: new Set() });
        return;
      }
      if (hit && !picked.has(hit.id)) board.set({ picked: new Set(at.shift ? [...picked, hit.id] : [hit.id]) });
      else if (hit && at.shift) board.set({ picked: new Set([...picked].filter((id) => id !== hit.id)) });
      doing = { kind: "move", from: at.p, before: doc };
    },
    move(board, at) {
      if (!doing) return;
      const { picked } = board.state;
      if (doing.kind === "box") {
        doing = { ...doing, to: at.p };
        board.repaint("live");
      } else if (doing.kind === "move") {
        const { before, from } = doing;
        board.preview({ ...before, items: moveItems(before.items, picked, at.p.x - from.x, at.p.y - from.y) });
      } else {
        const { before, box, corner } = doing;
        board.preview({ ...before, items: resizeItems(before.items, picked, box, corner, at.p) });
      }
    },
    up(board) {
      const did = doing;
      doing = null;
      if (!did) return;
      if (did.kind === "box") {
        const { from, to } = did;
        const inside = itemsIn(board.state.doc.items, { minX: Math.min(from.x, to.x), maxX: Math.max(from.x, to.x), minY: Math.min(from.y, to.y), maxY: Math.max(from.y, to.y) });
        board.set({ picked: new Set([...board.state.picked, ...inside.map((i) => i.id)]), said: inside.length ? `${inside.length} picked.` : "" });
      } else if (did.before !== board.state.doc) board.commit(board.state.doc, did.kind === "move" ? "Moved." : "Sized.", did.before);
    },
    cancel(board) {
      if (doing && doing.kind !== "box") board.preview(doing.before);
      doing = null;
      board.repaint("live");
    },
    paint(ctx, scene, board) {
      toPixelSpace(ctx, scene.ratio);
      ctx.strokeStyle = scene.palette.brand;
      ctx.lineWidth = 1.5;
      if (doing?.kind === "box") {
        const a = toScreen(scene.view, scene.size, doing.from);
        const b = toScreen(scene.view, scene.size, doing.to);
        ctx.fillStyle = scene.palette.brand;
        ctx.globalAlpha = 0.08;
        ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
        ctx.globalAlpha = 1;
        ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
      }
      const box = pickedBox(board);
      if (!box) return;
      const f = frame(scene, box);
      ctx.beginPath();
      ctx.roundRect(f.x, f.y, f.w, f.h, 6);
      ctx.stroke();
      for (const c of CORNERS) {
        const p = cornerAt(f, c);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = scene.palette.surface;
        ctx.fill();
        ctx.stroke();
      }
    },
  };
}

export function deletePicked(board: BoardStore) {
  const { doc, picked } = board.state;
  if (!picked.size) return;
  board.commit({ ...doc, items: doc.items.filter((i) => !picked.has(i.id)) }, picked.size === 1 ? "Removed." : `${picked.size} removed.`);
  board.set({ picked: new Set() });
}
