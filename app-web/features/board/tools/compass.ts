import { radiusOf } from "@/lib/domain/board/geometry/evaluate";
import type { Snap } from "@/lib/domain/board/geometry/snap";
import type { Radius } from "@/lib/domain/board/geometry/types";
import type { Vec } from "@/lib/domain/board/types";
import { toScreen } from "@/lib/domain/board/view";
import type { BoardStore } from "../engine/board";
import { tag } from "../engine/paint-graphs";
import { paintCompasses } from "../engine/paint-instruments";
import { toPixelSpace } from "../engine/scene";
import { make, paintSnap, snapFor } from "./geometry";
import type { Press, Tool } from "./tool";

const TURN = Math.PI * 2;
/** An arc is drawn a little past where the hand stopped at each end, as a real one is. */
const EXTRA = 0.05;

/**
 * The compasses, used as on paper. Press the needle down and pull to open them, or just press to keep the width
 * they had: keeping the width is what most constructions rest on, so it is the easy thing to do. Then draw round.
 * A tap instead of a sweep gives the whole circle.
 */
export function compassTool(): Tool {
  let centre: Snap | null = null;
  let stage: "place" | "open" | "ready" | "sweep" = "place";
  let pressed: Vec | null = null;
  let start = 0;
  let swept = 0;
  let angle = 0.7;
  let hover: Snap | null = null;
  let opening: Radius | null = null;

  const width = (board: BoardStore) => radiusOf(opening ?? board.state.opening, board.shapes) ?? 4;
  const reset = (board: BoardStore) => {
    centre = opening = pressed = hover = null;
    stage = "place";
    swept = 0;
    board.set({});
  };
  const turnTo = (at: Press) => {
    if (centre) angle = Math.atan2(at.p.y - centre.y, at.p.x - centre.x);
  };

  const draw = (board: BoardStore, full: boolean) => {
    const c = centre;
    // A width taken from two points that have since been rubbed out is still that width.
    const { opening: kept } = board.state;
    const tied = "from" in kept && board.shapes.get(kept.from) && board.shapes.get(kept.to);
    const r: Radius = "len" in kept || tied ? kept : { len: width(board) };
    const [from, to] = swept >= 0 ? [start, start + swept] : [start + swept, start];
    reset(board);
    if (!c) return;
    const span = full || to - from > TURN - 0.15 ? {} : { from: from - EXTRA, to: to + EXTRA };
    make(board, (put) => void put({ k: "arc", c: put(c), r, ...span }), full ? "Circle drawn with the compasses." : "Arc drawn.");
  };

  return {
    cursor: "crosshair",
    hint: () =>
      stage === "place"
        ? "Press the needle on a point. Pull to open the compasses, or just tap to keep this width."
        : stage === "open"
          ? "Pull to the width you want, then let go."
          : "Drag round to draw the arc. Tap for the whole circle. Esc puts the compasses down.",
    down(board, at) {
      pressed = at.s;
      if (stage === "place") {
        // The needle leaves a mark, so the centre is a real point that a width can be measured from.
        const snap = snapFor(board, at);
        make(board, (put) => void (centre = { kind: "point", id: put(snap), x: snap.x, y: snap.y }), "Needle down.");
        if (!centre) return;
        // Only a place pulled to counts as the width, not the crossing the needle itself went down on.
        hover = null;
        stage = "open";
      } else if (stage === "ready") {
        turnTo(at);
        start = angle;
        swept = 0;
        stage = "sweep";
      }
      board.set({});
    },
    move(board, at) {
      if (stage === "open" && centre && pressed && Math.hypot(at.s.x - pressed.x, at.s.y - pressed.y) > 8) {
        turnTo(at);
        const to = snapFor(board, at);
        // Opened from one point to another, or to a crossing, the width stays tied to them; anywhere else it is a length.
        hover = to.kind === "point" || to.kind === "meet" ? to : null;
        opening = centre.kind === "point" && to.kind === "point" ? { from: centre.id, to: to.id } : { len: Math.max(0.2, Math.round(Math.hypot(at.p.x - centre.x, at.p.y - centre.y) * 10) / 10) };
      } else if (stage === "sweep") {
        const before = angle;
        turnTo(at);
        let step = angle - before;
        if (step > Math.PI) step -= TURN;
        if (step < -Math.PI) step += TURN;
        swept = Math.max(-TURN, Math.min(TURN, swept + step));
      }
      board.repaint("live");
    },
    up(board, at) {
      if (stage === "open") {
        stage = "ready";
        const [from, to] = [centre, hover];
        hover = null;
        // The pencil end rests on the crossing, so it is marked: a rounded length would come apart when points move.
        if (from?.kind === "point" && to?.kind === "meet") {
          make(board, (put) => void (opening = { from: from.id, to: put(to) }), "Compasses opened to the crossing.");
        }
        if (opening) board.set({ opening });
        opening = null;
        board.set({});
      } else if (stage === "sweep") {
        const still = pressed && Math.hypot(at.s.x - pressed.x, at.s.y - pressed.y) < 8;
        draw(board, Boolean(still) || Math.abs(swept) < 0.06);
      }
    },
    hover(board, at) {
      if (stage === "place") hover = at && snapFor(board, at);
      else if (at) turnTo(at);
      board.repaint("live");
    },
    cancel: reset,
    paint(ctx, scene, board) {
      toPixelSpace(ctx, scene.ratio);
      const { palette: c } = scene;
      const r = width(board);
      if (!centre) {
        if (!hover) return;
        paintSnap(ctx, scene, hover);
        const n = toScreen(scene.view, scene.size, hover);
        paintCompasses(ctx, c, n, { x: n.x + Math.min(r * scene.view.scale, 260), y: n.y });
        return;
      }
      const n = toScreen(scene.view, scene.size, centre);
      const px = r * scene.view.scale;
      const tip = { x: n.x + Math.cos(angle) * px, y: n.y - Math.sin(angle) * px };
      ctx.save();
      ctx.setLineDash([2, 7]);
      ctx.strokeStyle = c.pencil;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(n.x, n.y, px, 0, TURN);
      ctx.stroke();
      ctx.restore();
      if (stage === "sweep") {
        ctx.strokeStyle = c.pencil;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(n.x, n.y, px, -start, -(start + swept), swept > 0);
        ctx.stroke();
      }
      paintSnap(ctx, scene, centre);
      if (hover) paintSnap(ctx, scene, hover);
      paintCompasses(ctx, c, n, tip);
      tag(ctx, scene, `${r.toFixed(1)} cm`, tip.x + 14, tip.y + 18, c.pencil, "left");
    },
  };
}
