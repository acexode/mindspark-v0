import type { SyncResult } from "./types";

/** The words of offline study, in one place. Plain on purpose: nobody saves a "pack" or waits for a "sync". Pure. */

export type DeviceWord = "phone" | "tablet" | "laptop" | "device";

/** What to call what the student is holding. "device" when we can't tell. */
export function deviceWord({ userAgent, touchPoints = 0 }: { userAgent: string; touchPoints?: number }): DeviceWord {
  if (/iPhone|iPod|Android.+Mobile|Windows Phone|Opera Mini|Mobile Safari/i.test(userAgent)) return /iPad/i.test(userAgent) ? "tablet" : "phone";
  if (/iPad|Android/i.test(userAgent)) return "tablet";
  // An iPad says it is a Mac; a Mac has no touch screen.
  if (/Macintosh/i.test(userAgent)) return touchPoints > 1 ? "tablet" : "laptop";
  return /Windows NT|CrOS|Linux/i.test(userAgent) ? "laptop" : "device";
}

const count = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;

/** "8 lessons · 120 questions", without a part that is empty. */
export function contentsLine({ lessons, questions }: { lessons: number; questions: number }): string {
  return [lessons > 0 && count(lessons, "lesson"), questions > 0 && count(questions, "question")].filter(Boolean).join(" · ");
}

/** "Fractions", "Fractions and Sets", "Fractions, Sets and Algebra". */
export function listNames(names: readonly string[]): string {
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** What came of work that has been sent. `xp` is off for students who are not shown any. */
export function sentLine(result: Pick<SyncResult, "answers" | "lessons" | "xp" | "opened">, { xp }: { xp: boolean }): string {
  const sent = [result.answers > 0 && count(result.answers, "answer"), result.lessons > 0 && count(result.lessons, "lesson")].filter((part): part is string => Boolean(part));
  const parts = [sent.length > 0 ? `${listNames(sent)} sent.` : "Your work was sent."];
  if (xp && result.xp > 0) parts.push(`+${result.xp.toLocaleString("en")}\u00a0XP.`);
  if (result.opened.length > 0) parts.push(`${listNames(result.opened)} ${result.opened.length === 1 ? "is" : "are"} open now.`);
  return parts.join(" ");
}

/** Work kept here because it could not be sent yet. */
export function waitingLine(waiting: number, device: DeviceWord): string {
  return waiting === 1
    ? `1 thing you did is kept on this ${device}, waiting to be sent.`
    : `${waiting.toLocaleString("en")} things you did are kept on this ${device}, waiting to be sent.`;
}

/** What a student can do about a topic that would not save, or work that would not send. */
export function problemLine(problem: "full" | "network" | "signed-out", device: DeviceWord): string {
  switch (problem) {
    case "full":
      return `This ${device} has no room left. Remove something you saved, or delete some photos or apps, and try again.`;
    case "network":
      return "The connection dropped before everything was saved. What did arrive is kept.";
    case "signed-out":
      return "Log in again to send what you did. Until then it is kept safe here.";
  }
}
