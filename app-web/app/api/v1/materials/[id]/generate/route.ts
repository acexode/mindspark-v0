import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { runMaterialTask, type MaterialEvent } from "@/lib/server/ai/materials";
import { providersOnlineFirst, studyLabAccess } from "@/lib/server/materials/access";
import { curriculumReference } from "@/lib/server/materials/reference";
import { getMaterial, saveOutputs } from "@/lib/server/materials/store";

const bodySchema = z.object({ task: z.enum(["explain", "questions", "both", "topic"]) });

/**
 * Runs a task on a material and streams progress as newline-delimited JSON. The result is saved when the run ends,
 * even if the student has left the page, so the work is never lost.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await studyLabAccess();
  if (!access.ok) return NextResponse.json({ error: access.message }, { status: access.status });

  const { id } = await params;
  const material = await getMaterial(access.profileId, id);
  if (!material) return NextResponse.json({ error: "That material was not found." }, { status: 404 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose explain, questions, both or topic." }, { status: 400 });

  const task = parsed.data.task;
  if (task === "topic" && !material.topic) return NextResponse.json({ error: "This material has no topic to write about." }, { status: 400 });
  if (task !== "topic" && !material.text.trim()) return NextResponse.json({ error: "Write the study guide first." }, { status: 409 });

  // The online model goes first when there is one: it writes better, and a laptop with no local model never has to fail first.
  const { providers, limited } = await providersOnlineFirst(task === "topic" ? "topic-guide" : "study-lab");
  const reference = task === "topic" && material.topic ? curriculumReference(material.topic.topic) : null;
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
        if (limited) emit({ type: "limit", kind: limited });
        // Nothing left to ask: what the student already has stays, and nothing is overwritten.
        if (limited && providers.length === 0) {
          emit({ type: "done", source: null });
          return;
        }
        if (reference) emit({ type: "info", text: `Built from your course content: ${reference.from}.` });
        const result = await runMaterialTask({ title: material.title, text: material.text, topic: material.topic, reference: reference?.text, task, providers, emit });
        if (result.explanation !== undefined || result.questions !== undefined || result.guide !== undefined) await saveOutputs(profileId, id, result);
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
