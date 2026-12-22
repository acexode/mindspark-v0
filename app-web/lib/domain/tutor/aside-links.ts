/**
 * Links shown under a tutor reply, chosen by code (never by the model): Why am I stuck? when the student says they
 * are stuck on a subtopic that has a root cause, and a worked example of the subtopic in explain mode. They travel in
 * a response header as JSON, so the reply text stays exactly what the model wrote.
 */
export interface TutorAsideLink {
  kind: "stuck" | "example";
  /** "Why am I stuck on Quadratic equations?", "Worked example: Solving by factorising". */
  title: string;
  /** One short line under the title: "Start with Factorisation (34%)". */
  detail?: string;
  href: string;
}

export const MAX_ASIDE_LINKS = 2;

/**
 * Whether a student's message says they are stuck or lost, in the words Nigerian secondary and university students
 * actually type ("I no understand", "I'm confused", "this is too hard"). A question about the work alone is not.
 */
const STUCK_PATTERNS: readonly RegExp[] = [
  /\bstuck\b/,
  /\b(don'?t|do not|dont|can'?t|cannot|can not|still don'?t|no) (really )?(understand|get|follow)\b/,
  /\bi no (understand|sabi|get)\b/,
  /\b(confus(ed|ing)|lost|clueless)\b/,
  /\b(too|very|so) (hard|difficult|confusing)\b/,
  /\bno idea\b/,
  /\bmakes? no sense\b/,
  /\b(hard|difficult) for me\b/,
];

export function saysStuck(message: string | undefined): boolean {
  if (!message) return false;
  const text = message.toLowerCase().replace(/[’`]/g, "'");
  return STUCK_PATTERNS.some((p) => p.test(text));
}

const isLink = (value: unknown): value is TutorAsideLink => {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    (v.kind === "stuck" || v.kind === "example") &&
    typeof v.title === "string" &&
    v.title.length <= 200 &&
    (v.detail === undefined || (typeof v.detail === "string" && v.detail.length <= 200)) &&
    typeof v.href === "string" &&
    // Only links inside the app.
    /^\/[a-z0-9/_-]*$/i.test(v.href)
  );
};

export function encodeAsideLinks(links: readonly TutorAsideLink[]): string {
  return encodeURIComponent(JSON.stringify(links.slice(0, MAX_ASIDE_LINKS)));
}

/** Reads the header back, dropping anything that is not a well-formed in-app link. */
export function decodeAsideLinks(header: string | null): TutorAsideLink[] {
  if (!header) return [];
  try {
    const parsed: unknown = JSON.parse(decodeURIComponent(header));
    return Array.isArray(parsed) ? parsed.filter(isLink).slice(0, MAX_ASIDE_LINKS) : [];
  } catch {
    return [];
  }
}

/** A link already shown earlier in the conversation is not shown again under a later reply. */
export function freshLinks(links: readonly TutorAsideLink[], shown: ReadonlySet<string>): TutorAsideLink[] {
  return links.filter((l) => !shown.has(l.href));
}
