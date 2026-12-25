import "server-only";
import { cleanNotes, notesPrompt, notesSchema, notesSystem, type DrawingNote } from "@/lib/domain/board/notes";
import type { Curriculum } from "@/lib/domain/student/curriculum";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import { tutorProviders, type TutorProvider } from "@/lib/server/ai/providers";
import { runStructuredTask } from "@/lib/server/ai/structured";
import { meter } from "@/lib/server/ai/usage/meter";
import { getTutorKey } from "@/lib/server/profile/tutor-key-store";

/** Whether the tutor can look at a drawing just now: an online model, and today's allowance not used up. No call is made. */
export type NotesReadiness = { ready: true } | { ready: false; reason: "offline" } | { ready: false; reason: "limited"; kind: LimitKind };

export async function notesReadiness(): Promise<NotesReadiness> {
  const key = (await getTutorKey()) ?? undefined;
  const online = tutorProviders(process.env, key, undefined, "careful").filter((p) => p.name !== "ollama");
  if (online.length === 0) return { ready: false, reason: "offline" };
  const { providers, limited } = await meter("board-notes", online);
  if (providers.length > 0) return { ready: true };
  return limited ? { ready: false, reason: "limited", kind: limited } : { ready: false, reason: "offline" };
}

export interface Drawing {
  /** PNG or JPEG, with the grid already on it. Never stored or logged. */
  picture: { data: Uint8Array; mimeType: string };
  /** The board's own list of what is on it. */
  objects: string;
  /** What the student said they want looked at. */
  ask?: string;
  /** The question the sketch belongs to (never its answer). */
  question?: string;
  curriculum?: Curriculum;
}

export type NotesResult = { ok: true; notes: DrawingNote[] } | { ok: false; message: string; limited?: LimitKind };

export async function notesOn(drawing: Drawing, options: { providers?: readonly TutorProvider[] } = {}): Promise<NotesResult> {
  const result = await runStructuredTask({
    task: "board-notes",
    schema: notesSchema,
    system: notesSystem(drawing.curriculum),
    prompt: notesPrompt(drawing),
    data: [
      ...(drawing.question ? [{ label: "question", text: drawing.question }] : []),
      ...(drawing.ask ? [{ label: "student-asked", text: drawing.ask }] : []),
      ...(drawing.objects ? [{ label: "objects", text: drawing.objects }] : []),
    ],
    images: [drawing.picture],
    tier: "careful",
    // Room for the model to work the drawing out before it writes.
    maxTokens: 4000,
    timeoutMs: 45_000,
    providers: options.providers,
  });
  if (result.ok) return { ok: true, notes: cleanNotes(result.value.notes, result.value.checks) };
  if (result.limited) return { ok: false, message: "Today's allowance for looking at drawings is used up. It comes back tomorrow.", limited: result.limited };
  return {
    ok: false,
    message: /online/.test(result.reason)
      ? "Looking at a drawing needs the online tutor, and it is not available right now."
      : "The tutor couldn't look at it just now. Try again in a moment.",
  };
}
