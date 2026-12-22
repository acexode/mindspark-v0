import { NextResponse, type NextRequest } from "next/server";
import { MAX_UPLOAD_BYTES } from "@/lib/domain/materials/sections";
import { homeworkAccess } from "@/lib/server/homework/access";
import { HomeworkReadError, MAX_PHOTO_BYTES, readDocument, readPhoto, readTyped, type ReadResult } from "@/lib/server/homework/read";
import { startSession } from "@/lib/server/homework/session";

const fail = (message: string, status: number, limited?: string) => NextResponse.json({ error: message, limited }, { status });

/**
 * Starts a homework session from typed text (JSON), a document or a photo (multipart, `kind` = "file" | "photo").
 * The questions read are saved for the student to confirm; nothing is answered or mapped yet. Photos are read
 * once and never stored.
 */
export async function POST(request: NextRequest) {
  const access = await homeworkAccess();
  if (!access.ok) return fail(access.message, access.status);

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > Math.max(MAX_UPLOAD_BYTES, MAX_PHOTO_BYTES) + 64 * 1024) return fail("That upload is too big.", 413);

  let read: ReadResult;
  try {
    if (request.headers.get("content-type")?.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return fail("Choose a file first.", 400);
      const bytes = new Uint8Array(await file.arrayBuffer());
      read = form.get("kind") === "photo" ? await readPhoto(bytes) : await readDocument(file.name, bytes);
    } else {
      const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
      if (!body || typeof body.text !== "string") return fail("Type or paste your question first.", 400);
      read = readTyped(body.text);
    }
  } catch (error) {
    if (error instanceof HomeworkReadError) return fail(error.message, 422, error.limited);
    throw error;
  }

  const session = await startSession(access.profileId, read);
  return NextResponse.json({ id: session.id, limited: read.limited ?? null }, { status: 201 });
}
