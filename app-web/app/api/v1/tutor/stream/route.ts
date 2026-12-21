import { NextResponse, type NextRequest } from "next/server";
import { buildTutorContext } from "@/features/tutor/server/context";
import { recordTutorTurn } from "@/features/tutor/server/record";
import { tutorRequestSchema } from "@/features/tutor/server/request";
import { streamTutorTurn } from "@/lib/server/ai/tutor";

/** Streams the reply as plain text; the provider that answered is reported in `x-tutor-source`. */
export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = tutorRequestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid tutor request" }, { status: 400 });

  const context = await buildTutorContext(parsed.data);
  const { source, promptVersion, stream, note, skillState, limited } = await streamTutorTurn(context);
  await recordTutorTurn(context, source);
  return new Response(stream, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "x-tutor-source": source,
      "x-tutor-prompt-version": promptVersion,
      ...(skillState ? { "x-skill-state": skillState } : {}),
      ...(limited ? { "x-tutor-limit": limited } : {}),
      ...(note ? { "x-tutor-note": encodeURIComponent(note) } : {}),
    },
  });
}
