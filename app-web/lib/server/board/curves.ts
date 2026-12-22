import "server-only";
import { readCurve, type CurveReading } from "@/lib/domain/board/graphs/read";
import type { BoardDoc } from "@/lib/domain/board/types";

/** Every curve on a board, read once on the server so the page can plot them the moment it opens. */
export function readingsFor(doc: BoardDoc): Record<string, CurveReading> {
  return Object.fromEntries(doc.curves.map((c) => [c.latex, readCurve(c.latex)]));
}
