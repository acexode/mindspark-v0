import { NextResponse, type NextRequest } from "next/server";
import { getQuestionById } from "@/lib/content/loader";
import { MAX_ASK } from "@/lib/domain/board/notes";
import { BOARD_ID } from "@/lib/domain/board/schema";
import { curriculumOf } from "@/lib/domain/student/curriculum";
import { photoType } from "@/lib/server/homework/read";
import { boardAccess } from "@/lib/server/board/access";
import { notesOn } from "@/lib/server/board/notes";
import { getBoard } from "@/lib/server/board/store";

const MAX_PICTURE = 3 * 1024 * 1024;
const fail = (message: string, status: number, limited?: string) => NextResponse.json({ error: message, limited }, { status });

/**
 * The tutor looks at one drawing, only when the student presses the button. The picture is read once and never
 * stored. The question a sketch belongs to is looked up here, without its answer.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await boardAccess();
  if (!access.ok) return fail(access.message, access.status);
  const { id } = await params;
  const board = BOARD_ID.test(id) ? await getBoard(access.profileId, id) : null;
  if (!board) return fail("Save something on the board first.", 404);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_PICTURE + 64 * 1024) return fail("That drawing is too big to send.", 413);

  const form = await request.formData().catch(() => null);
  const file = form?.get("picture");
  if (!(file instanceof File) || file.size > MAX_PICTURE) return fail("The picture did not arrive. Try again.", 400);
  const data = new Uint8Array(await file.arrayBuffer());
  const mimeType = photoType(data);
  if (!mimeType) return fail("The picture did not arrive. Try again.", 400);
  const words = (key: string, max: number) => {
    const value = form?.get(key);
    return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined;
  };
  const question = board.link?.kind === "question" || board.link?.kind === "workspace" ? getQuestionById(board.link.ref)?.stem : undefined;
  const result = await notesOn({ picture: { data, mimeType }, objects: words("objects", 4_000) ?? "", ask: words("ask", MAX_ASK), question, curriculum: curriculumOf(access.profile) });
  return result.ok ? NextResponse.json({ notes: result.notes }) : fail(result.message, 503, result.limited);
}
