import { addObject, canMove, MAX_OBJECTS, movePoint, removeObjects, type NewObject } from "@/lib/domain/board/geometry/build";
import { objectAt, snapAt, type Snap } from "@/lib/domain/board/geometry/snap";
import { isLineKind, type GeoObject } from "@/lib/domain/board/geometry/types";
import type { BoardDoc, Vec } from "@/lib/domain/board/types";
import { toScreen } from "@/lib/domain/board/view";
import type { BoardStore } from "../engine/board";
import { ring } from "../engine/paint-geometry";
import { tag } from "../engine/paint-graphs";
import { paintRuler } from "../engine/paint-instruments";
import { toPixelSpace, type Ctx, type Scene } from "../engine/scene";
import type { Press, Tool } from "./tool";

const reachPx = (at: Pick<Press, "by">) => (at.by === "mouse" ? 12 : 22);
export const snapFor = (board: BoardStore, at: Press): Snap => snapAt(board.geo, board.shapes, at.p.x, at.p.y, board.px(reachPx(at)));

/** Puts an object on the board as one step; returns its id, or null when the board is full. */
export function make(board: BoardStore, build: (put: (o: NewObject | Snap) => string) => void, said: string) {
  let geo: GeoObject[] = [...board.state.doc.geo];
  const put = (o: NewObject | Snap): string => {
    if ("kind" in o && o.kind === "point") return o.id;
    const added = addObject(geo, "kind" in o ? o.make : o);
    geo = added.objects;
    return added.id;
  };
  build(put);
  if (geo.length > MAX_OBJECTS) return board.set({ said: "This board has as many objects as it can hold." });
  if (geo.length !== board.state.doc.geo.length) board.commit({ ...board.state.doc, geo }, said);
}

const SNAP_WORDS: Record<Snap["kind"], string> = { point: "", meet: "crossing", on: "on the line", free: "" };

/** A ring where the press would land, named when it is something exact. */
export function paintSnap(ctx: Ctx, scene: Scene, snap: Snap) {
  const p = toScreen(scene.view, scene.size, snap);
  if (snap.kind === "free") {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = scene.palette.brand;
    ctx.fill();
    return;
  }
  ring(ctx, p.x, p.y, snap.kind === "on" ? 7 : 10, scene.palette.brand);
  if (SNAP_WORDS[snap.kind]) tag(ctx, scene, SNAP_WORDS[snap.kind], p.x + 14, p.y + 22, scene.palette.brand, "left");
}

/** Pick up points and slide them; everything built on them follows. */
export function moveTool(): Tool {
  let dragging: { id: string; before: BoardDoc } | null = null;
  let from: Vec | null = null;
  return {
    cursor: "default",
    hint: (board) => (board.state.geoPicked ? "Drag a point and watch what follows it." : "Drag a point. Whatever was built on it moves too."),
    down(board, at) {
      const hit = objectAt(board.geo, board.shapes, at.p.x, at.p.y, board.px(reachPx(at)));
      board.set({ geoPicked: hit?.id ?? null });
      if (hit && canMove(hit)) dragging = { id: hit.id, before: board.state.doc };
      else if (!hit) from = at.s;
    },
    move(board, at) {
      if (dragging) board.preview({ ...board.state.doc, geo: movePoint(board.state.doc.geo, dragging.id, at.p.x, at.p.y) });
      else if (from) {
        const { view } = board.state;
        board.set({ view: { ...view, cx: view.cx - (at.s.x - from.x) / view.scale, cy: view.cy + (at.s.y - from.y) / view.scale } });
        from = at.s;
      }
    },
    up(board) {
      const did = dragging;
      dragging = from = null;
      if (did && did.before !== board.state.doc) board.commit(board.state.doc, "Point moved.", did.before);
    },
    cancel(board) {
      if (dragging) board.preview(dragging.before);
      dragging = from = null;
    },
  };
}

export function pointTool(): Tool {
  let snap: Snap | null = null;
  return {
    cursor: "crosshair",
    hint: () => "Tap to mark a point. Near a crossing it lands exactly on it.",
    hover(board, at) {
      snap = at && snapFor(board, at);
      board.repaint("live");
    },
    up(board, at) {
      snap = null;
      make(board, (put) => void put(snapFor(board, at)), "Point marked.");
    },
    paint(ctx, scene) {
      if (!snap) return;
      toPixelSpace(ctx, scene.ratio);
      paintSnap(ctx, scene, snap);
    },
  };
}

type Pair = "segment" | "ray" | "infinite" | "circle" | "mid";
const PAIR: Record<Pair, { first: string; second: string; done: string }> = {
  segment: { first: "Press on the first point.", second: "Now the second point.", done: "Points joined." },
  ray: { first: "Press where the line starts.", second: "Now a point it goes through.", done: "Line drawn." },
  infinite: { first: "Press on a point the line goes through.", second: "Now a second point.", done: "Line drawn." },
  circle: { first: "Press on the centre.", second: "Now a point the circle goes through.", done: "Circle drawn." },
  mid: { first: "Press on one end.", second: "Now the other end.", done: "Midpoint marked." },
};

/** Tools that need two points: press, slide and let go, or tap one and then the other. */
export function pairTool(kind: Pair): Tool {
  let first: Snap | null = null;
  let now: Snap | null = null;
  let pressed: Vec | null = null;
  let waiting = false;

  const finish = (board: BoardStore, second: Snap) => {
    const a = first;
    first = now = null;
    waiting = false;
    if (!a || Math.hypot(a.x - second.x, a.y - second.y) < board.px(5)) return board.repaint("live");
    make(
      board,
      (put) => {
        const from = put(a);
        const to = put(second);
        if (kind === "circle") put({ k: "circle", c: from, p: to });
        else put({ k: kind === "infinite" ? "line" : kind, a: from, b: to } as NewObject);
      },
      PAIR[kind].done,
    );
  };

  return {
    cursor: "crosshair",
    hint: () => (waiting ? PAIR[kind].second : PAIR[kind].first),
    down(board, at) {
      pressed = at.s;
      now = snapFor(board, at);
      if (!waiting) first = now;
      board.repaint("live");
    },
    move(board, at) {
      now = snapFor(board, at);
      board.repaint("live");
    },
    up(board, at) {
      const moved = pressed && Math.hypot(at.s.x - pressed.x, at.s.y - pressed.y) > 10;
      if (waiting || moved) finish(board, snapFor(board, at));
      else {
        waiting = true;
        board.set({}); // the hint changes
      }
    },
    hover(board, at) {
      now = at && snapFor(board, at);
      board.repaint("live");
    },
    cancel(board) {
      first = now = null;
      waiting = false;
      board.set({});
    },
    paint(ctx, scene) {
      toPixelSpace(ctx, scene.ratio);
      if (first && now) {
        const a = toScreen(scene.view, scene.size, first);
        const b = toScreen(scene.view, scene.size, now);
        const cm = Math.hypot(first.x - now.x, first.y - now.y);
        if (kind !== "circle") paintRuler(ctx, scene.palette, a, b, scene.view.scale);
        ctx.strokeStyle = scene.palette.blue;
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (kind === "circle") ctx.arc(a.x, a.y, cm * scene.view.scale, 0, Math.PI * 2);
        else {
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
        ctx.stroke();
        if (cm > 0.2) tag(ctx, scene, `${cm.toFixed(1)} cm`, b.x + 16, b.y - 18, scene.palette.blue, "left");
      }
      if (first) paintSnap(ctx, scene, first);
      if (now) paintSnap(ctx, scene, now);
    },
  };
}

/** A line through a point, at right angles or parallel to another: tap the line and the point, in either order. */
export function throughTool(kind: "perp" | "parallel"): Tool {
  let line: string | null = null;
  let point: Snap | null = null;
  return {
    cursor: "crosshair",
    hint: () => (line ? "Now the point it goes through." : point ? "Now the line to follow." : "Tap a line, then a point."),
    up(board, at) {
      const snap = snapFor(board, at);
      const hit = objectAt(board.geo, board.shapes, at.p.x, at.p.y, board.px(reachPx(at)));
      if (hit && isLineKind(hit) && !line && snap.kind !== "point" && snap.kind !== "meet") line = hit.id;
      else point = snap;
      const l = line;
      const p = point;
      if (!l || !p) return board.set({});
      line = point = null;
      make(board, (put) => void put({ k: kind, p: put(p), l }), kind === "perp" ? "Perpendicular drawn." : "Parallel drawn.");
    },
    cancel(board) {
      line = point = null;
      board.set({});
    },
  };
}

export function removeTool(): Tool {
  let over: GeoObject | null = null;
  const find = (board: BoardStore, at: Press) => {
    const hit = objectAt(board.geo, board.shapes, at.p.x, at.p.y, board.px(reachPx(at)));
    return hit?.given ? null : hit;
  };
  return {
    cursor: "crosshair",
    hint: () => "Tap what you want gone. Anything built on it goes with it.",
    hover(board, at) {
      const hit = at && find(board, at);
      if (hit?.id !== over?.id) {
        over = hit;
        board.set({ geoPicked: hit?.id ?? null });
      }
    },
    up(board, at) {
      const hit = find(board, at);
      over = null;
      if (hit) board.commit({ ...board.state.doc, geo: removeObjects(board.state.doc.geo, [hit.id]) }, "Rubbed out.");
      board.set({ geoPicked: null });
    },
  };
}
