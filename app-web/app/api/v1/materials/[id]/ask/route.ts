import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { askPrompt, MAX_QUESTION_CHARS, relevantExcerpt } from "@/lib/domain/materials/chat";
import { answerQuestion } from "@/lib/server/ai/material-chat";
import { limitLine } from "@/lib/domain/ai-usage/wording";
import { providersOnlineFirst, studyLabAccess } from "@/lib/server/materials/access";
import { appendChat, getMaterial } from "@/lib/server/materials/store";

const bodySchema = z.object({ question: z.string().trim().min(2, "Type your question first.").max(MAX_QUESTION_CHARS, "Keep the question shorter.") });

/** Answers a question about one material and streams the answer as plain text. The exchange is saved when it ends. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await studyLabAccess();
  if (!access.ok) return NextResponse.json({ error: access.message }, { status: access.status });

  const { id } = await params;
  const material = await getMaterial(access.profileId, id);
  if (!material) return NextResponse.json({ error: "That material was not found." }, { status: 404 });
  if (!material.text.trim()) return NextResponse.json({ error: "Write the study guide first, then ask about it." }, { status: 409 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Type your question first." }, { status: 400 });

  const history = material.chat ?? [];
  const { question } = parsed.data;
  const prompt = askPrompt({ title: material.title, material: relevantExcerpt(material.text, question, history), question, history });
  const { providers, limited } = await providersOnlineFirst("material-chat");
  if (limited && providers.length === 0) return NextResponse.json({ error: limitLine(limited, "study-lab"), limit: limited }, { status: 429 });
  const encoder = new TextEncoder();
  const profileId = access.profileId;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (text: string) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          open = false; // the student left; finish and save anyway
        }
      };
      let answer = "";
      try {
        answer = await answerQuestion({ providers, prompt, signal: request.signal, onText: (chunk) => send(chunk) });
      } catch (error) {
        console.warn("[study-lab] ask failed", error instanceof Error ? error.message : error);
      }
      if (!answer.trim()) {
        send(limited ? limitLine(limited, "study-lab") : "Sorry, I could not answer that just now. Check that a model is available, then try again.");
      } else {
        await appendChat(profileId, id, [
          { role: "student", text: question },
          { role: "tutor", text: answer.trim() },
        ]);
      }
      if (open) controller.close();
    },
  });

  return new Response(stream, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
