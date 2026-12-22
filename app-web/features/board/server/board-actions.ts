"use server";

import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { CurveReading } from "@/lib/domain/board/graphs/read";
import { readCurve } from "@/lib/domain/board/graphs/read";
import { BOARD_ID, boardLinkSchema, MAX_LATEX } from "@/lib/domain/board/schema";
import { PAPERS, type Board, type BoardLink, type Paper } from "@/lib/domain/board/types";
import { boardAccess } from "@/lib/server/board/access";
import { readingsFor } from "@/lib/server/board/curves";
import { createBoard, deleteBoard, getBoard, linkedId } from "@/lib/server/board/store";

/** A form action: a new sheet of the chosen paper, then straight to it. */
export async function newBoard(form: FormData): Promise<void> {
  const access = await boardAccess();
  if (!access.ok) redirect("/onboarding");
  const asked = form.get("paper");
  const paper: Paper = PAPERS.find((p) => p === asked) ?? "squared";
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "Africa/Lagos" }).format(new Date());
  const made = await createBoard(access.profileId, { title: `Board, ${day}`, paper });
  revalidatePath("/board");
  redirect((made.ok ? `/board/${made.board.id}` : "/board?full=1") as Route);
}

export async function removeBoard(id: string): Promise<void> {
  const access = await boardAccess();
  if (!access.ok || !BOARD_ID.test(id)) return;
  await deleteBoard(access.profileId, id);
  revalidatePath("/board");
}

/** Reads an equation for the graph. The Compute Engine stays on the server; the browser gets the tree to plot. */
export async function readEquation(latex: string): Promise<CurveReading> {
  const access = await boardAccess();
  if (!access.ok) return { ok: false, message: access.message };
  if (typeof latex !== "string" || latex.length > MAX_LATEX) return { ok: false, message: "That equation is too long to plot." };
  return readCurve(latex);
}

export interface OpenSketch {
  id: string;
  link: BoardLink;
  board: Board | null;
  readings: Record<string, CurveReading>;
}

/** The sketch kept with a question, or where a new one will go. Nothing is saved until something is drawn. */
export async function openSketch(raw: BoardLink): Promise<OpenSketch | null> {
  const access = await boardAccess();
  const link = boardLinkSchema.safeParse(raw);
  if (!access.ok || !link.success) return null;
  const id = linkedId(link.data);
  const board = await getBoard(access.profileId, id);
  return { id, link: link.data, board, readings: board ? readingsFor(board.doc) : {} };
}
