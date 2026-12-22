import { evaluate } from "@/lib/domain/board/geometry/evaluate";
import type { BoardStore } from "./board";
import type { CurveFeature } from "./features";
import type { Palette } from "./palette";
import type { Scene } from "./scene";

/** What the board looks like right now, ready to paint. */
export function makeScene(board: BoardStore, palette: Palette, ratio: number, features: readonly CurveFeature[]): Scene {
  const { doc, view, size, ghost, glow, geoPicked, editing } = board.state;
  // A faint step hangs on the student's own starting points, wherever they have been dragged to.
  const ghostShapes = ghost.length ? evaluate([...board.geo.filter((o) => o.given), ...ghost]) : undefined;
  return {
    doc: board.geo === doc.geo ? doc : { ...doc, geo: [...board.geo] },
    view,
    size,
    ratio,
    palette,
    shapes: board.shapes,
    curves: board.curves,
    features,
    ghost,
    ghostShapes,
    glow,
    picked: geoPicked ? new Set([geoPicked]) : undefined,
    hidden: editing?.id ? new Set([editing.id]) : undefined,
  };
}
