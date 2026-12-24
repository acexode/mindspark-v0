import { describeBoard } from "@/lib/domain/board/describe";
import { NOTE_COLUMNS, NOTE_ROWS } from "@/lib/domain/board/notes";
import type { Box } from "@/lib/domain/board/view";
import type { BoardStore } from "./board";
import { drawPicture, toBlob } from "./export-png";

/** The picture the tutor sees: the drawing on white with a faint lettered grid, and the board's own list of exact things. */
export async function pictureForNotes(board: BoardStore): Promise<{ blob: Blob; box: Box; objects: string } | null> {
  const picture = drawPicture(board, 1000, 1);
  const ctx = picture?.canvas.getContext("2d");
  if (!picture || !ctx) return null;
  const { canvas, box } = picture;
  const [w, h] = [canvas.width / NOTE_COLUMNS.length, canvas.height / NOTE_ROWS];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 0.4;
  ctx.setLineDash([3, 6]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = ctx.fillStyle = "gray";
  ctx.font = "600 13px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.beginPath();
  for (let i = 1; i < NOTE_COLUMNS.length; i += 1) {
    ctx.moveTo(i * w, 0);
    ctx.lineTo(i * w, canvas.height);
  }
  for (let i = 1; i < NOTE_ROWS; i += 1) {
    ctx.moveTo(0, i * h);
    ctx.lineTo(canvas.width, i * h);
  }
  ctx.stroke();
  NOTE_COLUMNS.forEach((c, i) => Array.from({ length: NOTE_ROWS }, (_, r) => ctx.fillText(`${c}${r + 1}`, i * w + 5, r * h + 4)));
  const blob = await toBlob(canvas, "image/jpeg", 0.88);
  // Strokes are in the picture; what helps in words is what is exact: points, lines, equations, labels.
  const objects = describeBoard(board.state.doc, board.shapes, board.state.readings)
    .filter((l) => !/^(Pen stroke|Highlight)/.test(l.name))
    .slice(0, 60)
    .map((l) => `${l.name}: ${l.detail}`)
    .join("\n");
  return blob && { blob, box, objects };
}
