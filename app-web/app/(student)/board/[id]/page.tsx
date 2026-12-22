import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { BoardRoom } from "@/features/board/components/board-room";
import { BOARD_ID } from "@/lib/domain/board/schema";
import { boardAccess } from "@/lib/server/board/access";
import { readingsFor } from "@/lib/server/board/curves";
import { notesReadiness } from "@/lib/server/board/notes";
import { getBoard } from "@/lib/server/board/store";

export const metadata: Metadata = { title: "Board" };

export default async function BoardPage({ params }: { params: Promise<{ id: string }> }) {
  const access = await boardAccess();
  if (!access.ok) redirect("/onboarding");
  const { id } = await params;
  const board = BOARD_ID.test(id) ? await getBoard(access.profileId, id) : null;
  if (!board) notFound();
  return <BoardRoom start={board} readings={readingsFor(board.doc)} backHref="/board" tutor={await notesReadiness()} />;
}
