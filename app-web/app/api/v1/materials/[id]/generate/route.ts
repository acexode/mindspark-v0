import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { runMaterialTask, type MaterialEvent } from "@/lib/server/ai/materials";
import { providersForStudent, studyLabAccess } from "@/lib/server/materials/access";
import { getMaterial, saveOutputs } from "@/lib/server/materials/store";

const bodySchema = z.object({ task: z.enum(["explain", "questions", "both"]) });

/**
 * Runs a task on a material and streams progress as newline-delimited JSON. The result is saved when the run ends,
 * even if the student has left the page, so the work is never lost.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await studyLabAccess();
  if (!access.ok) return NextResponse.json({ error: access.message }, { status: access.status });

  const { id } = await params;
  const material = getMaterial(access.profileId, id);
  if (!material) return NextResponse.json({ error: "That material was not found." }, { status: 404 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose explain, questions or both." }, { status: 400 });

  const { providers } = await providersForStudent();
  const encoder = new TextEncoder();
  const profileId = access.profileId;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const emit = (event: MaterialEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          open = false; // the page went away; keep working so the result is saved
        }
      };
      try {
        const result = await runMaterialTask({ title: material.title, text: material.text, task: parsed.data.task, providers, emit });
        if (result.explanation !== undefined || result.questions !== undefined) saveOutputs(profileId, id, result);
      } catch (error) {
        console.warn("[study-lab] run failed", error instanceof Error ? error.message : error);
        emit({ type: "error", message: "Something went wrong while working on that. Try again." });
      } finally {
        if (open) controller.close();
      }
    },
  });

  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}
