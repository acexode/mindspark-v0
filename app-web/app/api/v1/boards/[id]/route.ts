import { NextResponse, type NextRequest } from "next/server";
import { BOARD_ID, MAX_DOC_BYTES, saveSchema } from "@/lib/domain/board/schema";
import { boardAccess } from "@/lib/server/board/access";
import { saveBoard } from "@/lib/server/board/store";

const fail = (reason: "signed-out" | "too-big" | "invalid" | "missing" | "stale", status: number) => NextResponse.json({ ok: false, reason }, { status });

/**
 * Saves one board. A route and not a server action: autosave must not hold up or refresh the page, and a last save
 * as the page closes has to be sendable with `keepalive`.
 */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await boardAccess();
  if (!access.ok) return fail("signed-out", access.status);
  const { id } = await params;
  if (!BOARD_ID.test(id)) return fail("missing", 404);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_DOC_BYTES * 2) return fail("too-big", 413);
  const text = await request.text();
  if (text.length > MAX_DOC_BYTES + 2_000) return fail("too-big", 413);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return fail("invalid", 400);
  }
  const parsed = saveSchema.safeParse(body);
  if (!parsed.success) return fail("invalid", 422);
  const result = await saveBoard(access.profileId, id, parsed.data);
  if (!result.ok) return fail(result.reason, result.reason === "stale" ? 409 : 404);
  return NextResponse.json({ ok: true, rev: result.rev });
}
