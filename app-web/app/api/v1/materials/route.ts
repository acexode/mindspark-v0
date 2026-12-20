import { NextResponse, type NextRequest } from "next/server";
import { MAX_MATERIALS } from "@/lib/domain/materials/limits";
import { guessTitle, MAX_UPLOAD_BYTES, planSections } from "@/lib/domain/materials/sections";
import { studyLabAccess } from "@/lib/server/materials/access";
import { ExtractError, fromPastedText, fromUpload, type Extracted } from "@/lib/server/materials/extract";
import { createMaterial } from "@/lib/server/materials/store";

const fail = (message: string, status: number) => NextResponse.json({ error: message }, { status });

/** Creates a material from pasted text (JSON) or an uploaded file (multipart). Nothing is generated yet. */
export async function POST(request: NextRequest) {
  const access = await studyLabAccess();
  if (!access.ok) return fail(access.message, access.status);

  // Refuse an oversized body before reading it.
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_UPLOAD_BYTES + 64 * 1024) return fail("That upload is too big.", 413);

  let extracted: Extracted;
  let title = "";
  let fileName: string | undefined;
  try {
    if (request.headers.get("content-type")?.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      title = String(form.get("title") ?? "").trim();
      if (!(file instanceof File)) return fail("Choose a file to upload.", 400);
      fileName = file.name;
      extracted = await fromUpload(file.name, new Uint8Array(await file.arrayBuffer()));
    } else {
      const body = (await request.json().catch(() => null)) as { text?: unknown; title?: unknown } | null;
      if (!body || typeof body.text !== "string") return fail("Paste some text first.", 400);
      title = typeof body.title === "string" ? body.title.trim() : "";
      extracted = fromPastedText(body.text);
    }
  } catch (error) {
    if (error instanceof ExtractError) return fail(error.message, 422);
    throw error;
  }

  const plan = planSections(extracted.text);
  const created = await createMaterial(access.profileId, {
    // A named file keeps its name; pasted text is titled from its first line.
    title: (title || (fileName ? fileName.replace(/\.[^.]+$/, "") : guessTitle(extracted.text, "Pasted notes"))).slice(0, 120),
    source: extracted.source,
    fileName,
    text: extracted.text,
    totalChars: plan.totalChars,
    usedChars: plan.usedChars,
    truncated: plan.truncated,
  });
  if (!created.ok) return fail(`You can keep up to ${MAX_MATERIALS} materials. Delete one to add another.`, 409);

  return NextResponse.json({ id: created.material.id }, { status: 201 });
}
