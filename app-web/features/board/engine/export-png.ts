import { boxOfDoc } from "@/lib/domain/board/miniature";
import { fit, visibleBox, type Box } from "@/lib/domain/board/view";
import type { BoardStore } from "./board";
import { featureFinder } from "./features";
import { makeScene } from "./make-scene";
import { paintScene } from "./paint";
import { paintMaths } from "./paint-maths";
import { readPalette } from "./palette";

/** Longest side of a saved picture, in CSS pixels before doubling. */
const LONG = 1400;

/** Colours for paper: a picture is always on a light sheet, whatever the screen's theme, so it prints and shares well. */
function lightPalette() {
  const probe = document.createElement("div");
  probe.dataset.theme = "light";
  probe.className = "bd-light";
  document.body.append(probe);
  const palette = readPalette(probe);
  probe.remove();
  return palette;
}

/**
 * The whole drawing as a picture, not just what the window shows. `box` is what it covers, so notes placed on the
 * picture can be put back in the right place on the board.
 */
export function drawPicture(board: BoardStore, long = LONG, ratio = 2): { canvas: HTMLCanvasElement; box: Box } | null {
  const drawn = boxOfDoc(board.state.doc, board.state.readings);
  if (!drawn) return null;
  const pad = Math.max(0.8, (drawn.maxX - drawn.minX) * 0.05);
  const w = drawn.maxX - drawn.minX + pad * 2;
  const h = drawn.maxY - drawn.minY + pad * 2;
  const scale = Math.min(long / w, long / h, 80);
  const size = { w: Math.max(320, Math.round(w * scale)), h: Math.max(240, Math.round(h * scale)) };
  const view = { ...fit(drawn, size, 0, 1000), scale };
  const canvas = document.createElement("canvas");
  canvas.width = size.w * ratio;
  canvas.height = size.h * ratio;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const palette = lightPalette();
  const scene = { ...makeScene(board, palette, ratio, featureFinder(board)()), view, size, picked: undefined, ghost: undefined, ghostShapes: undefined, hidden: undefined };
  paintScene(ctx, scene);
  paintMaths(ctx, scene);
  return { canvas, box: visibleBox(view, size) };
}

export function toBlob(canvas: HTMLCanvasElement, type = "image/png", quality?: number): Promise<Blob | null> {
  return new Promise((done) => canvas.toBlob(done, type, quality));
}

export async function downloadPicture(board: BoardStore, title: string): Promise<boolean> {
  const picture = drawPicture(board);
  const blob = picture && (await toBlob(picture.canvas));
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${title.replace(/[^\p{L}\p{N} ,_-]+/gu, "").trim() || "Board"}.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
