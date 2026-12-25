import { NextResponse, type NextRequest } from "next/server";
import { MAX_UPLOAD_BYTES } from "@/lib/domain/materials/sections";
import { curriculumOf, isIgcse } from "@/lib/domain/student/curriculum";
import { kindsFor, TIMER_CHOICES, vivaKind } from "@/lib/domain/viva/kinds";
import type { SessionLength, VivaKind } from "@/lib/domain/viva/types";
import { ExtractError, fromPastedText, fromUpload } from "@/lib/server/materials/extract";
import { vivaAccess } from "@/lib/server/viva/access";
import { documentTitle, fromBrief, fromCourse, fromDocument, fromTopic, SourceError, type BuiltSource } from "@/lib/server/viva/source";
import { createVivaSession, MAX_VIVA_SESSIONS } from "@/lib/server/viva/store";

const fail = (message: string, status: number) => NextResponse.json({ error: message }, { status });

type Fields = Record<string, string>;

function settingsFrom(fields: Fields): { length: SessionLength; timerSeconds: number | null } {
  const timer = Number(fields.timer);
  return {
    length: fields.length === "short" ? "short" : "standard",
    timerSeconds: TIMER_CHOICES.includes(timer) && timer > 0 ? timer : null,
  };
}

async function buildSource(kind: VivaKind, fields: Fields, file: File | null, selectedSubjectIds: string[]): Promise<BuiltSource> {
  if (kind.source === "brief") return fromBrief(fields.brief ?? "");
  if (kind.source === "topic") return fromTopic(fields.topic ?? "");
  if (kind.source === "course") return fromCourse({ selectedSubjectIds }, fields.courseId ?? "", fields.topicId ?? "");
  const extracted = file ? await fromUpload(file.name, new Uint8Array(await file.arrayBuffer())) : fromPastedText(fields.text ?? "");
  return fromDocument(extracted.text, documentTitle(kind, fields.title ?? "", file?.name), file?.name);
}

/**
 * Starts a viva or interview session from what the student brought (a file, pasted text, a course module, a few lines
 * about themselves or a topic). The panel is not called in yet: that happens when the student is ready.
 */
export async function POST(request: NextRequest) {
  const access = await vivaAccess();
  if (!access.ok) return fail(access.message, access.status);
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_UPLOAD_BYTES + 64 * 1024) return fail("That upload is too big.", 413);

  const fields: Fields = {};
  let file: File | null = null;
  if (request.headers.get("content-type")?.includes("multipart/form-data")) {
    const form = await request.formData();
    for (const [key, value] of form.entries()) {
      if (value instanceof File) file = key === "file" && value.size > 0 ? value : file;
      else fields[key] = value;
    }
  } else {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return fail("Something was missing. Try again.", 400);
    for (const [key, value] of Object.entries(body)) if (typeof value === "string" || typeof value === "number") fields[key] = String(value);
  }

  const kind = vivaKind(fields.kind ?? "");
  if (!kind || !kindsFor(access.profile.educationLevel, curriculumOf(access.profile)).includes(kind)) return fail("Choose a kind of session first.", 400);

  let source: BuiltSource;
  try {
    source = await buildSource(kind, fields, file, access.profile.selectedSubjectIds);
  } catch (error) {
    if (error instanceof ExtractError || error instanceof SourceError) return fail(error.message, 422);
    throw error;
  }

  const created = await createVivaSession(access.profileId, {
    kind: kind.id,
    title: source.title,
    source: source.info,
    sections: source.sections,
    settings: settingsFrom(fields),
    ...(isIgcse(access.profile) ? { curriculum: "igcse" as const } : {}),
  });
  if (!created.ok) return fail(`You can keep up to ${MAX_VIVA_SESSIONS} sessions. Delete an old one to start another.`, 409);
  return NextResponse.json({ id: created.session.id }, { status: 201 });
}
