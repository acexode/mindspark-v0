/**
 * What the offline app should show for an address. It answers at every address of the site when there is no connection
 * (docs/offline-design.md §2), so an address is read here rather than by the router. Pure.
 */
export type OfflinePlace =
  /** `needs` names what was asked for, when it cannot work without a connection. */
  | { kind: "home"; needs: string | null }
  | { kind: "subject"; subject: string }
  | { kind: "topic"; subject: string; topic: string }
  | { kind: "lesson"; subject: string; topic: string; lesson: string }
  | { kind: "practice"; subject: string; topic: string; lesson: string | null }
  | { kind: "revise"; subject: string; topic: string };

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The first part of an address, and what a student calls the page there. */
const NEEDS_CONNECTION: Record<string, string> = {
  arena: "The Arena",
  board: "The Board",
  challenges: "A challenge",
  classes: "Your classes",
  drafting: "The drafting studio",
  gpa: "Your results",
  homework: "Homework help",
  igcse: "Exam practice",
  labs: "A practical",
  mistakes: "Your mistakes notebook",
  placement: "The starting check",
  planner: "Your study plan",
  profile: "Your profile",
  progress: "Your progress",
  quiz: "A quiz",
  report: "Your report",
  results: "Your results",
  skills: "Study tools",
  ssce: "WAEC and NECO practice",
  "study-lab": "Study Lab",
  tutor: "The tutor",
  utme: "UTME practice",
  viva: "A practice interview",
  workspace: "Working step by step",
};

export function readAddress(pathname: string, search = ""): OfflinePlace {
  const [area = "", ...rest] = pathname.split("/").filter(Boolean).map((part) => part.toLowerCase());
  const [subject, topic, lesson, deeper] = rest;
  const slugs = rest.every((part) => SLUG.test(part));

  if (slugs && subject) {
    // Pages under a lesson (its worked examples, Teach Me Back) are not saved: the lesson itself is the nearest thing.
    if (area === "learn" && topic) return lesson ? { kind: "lesson", subject, topic, lesson } : { kind: "topic", subject, topic };
    if (area === "practice" && topic) {
      const only = new URLSearchParams(search).get("subtopic");
      return { kind: "practice", subject, topic, lesson: only && SLUG.test(only) ? only : null };
    }
    if (area === "revise" && topic && !lesson) return { kind: "revise", subject, topic };
    if (area === "library" && topic && !lesson && !deeper) return { kind: "topic", subject, topic };
    if (area === "library" || area === "learn" || area === "practice" || area === "revise") return { kind: "subject", subject };
  }
  return { kind: "home", needs: Object.hasOwn(NEEDS_CONNECTION, area) ? NEEDS_CONNECTION[area]! : null };
}

/** The address of a place: the same one the page has with a connection, so a reload or a shared link still works. */
export function addressOf(place: OfflinePlace): string {
  switch (place.kind) {
    case "home":
      return "/offline";
    case "subject":
      return `/library/${place.subject}`;
    case "topic":
      return `/library/${place.subject}/${place.topic}`;
    case "lesson":
      return `/learn/${place.subject}/${place.topic}/${place.lesson}`;
    case "practice":
      return `/practice/${place.subject}/${place.topic}${place.lesson ? `?subtopic=${place.lesson}` : ""}`;
    case "revise":
      return `/revise/${place.subject}/${place.topic}`;
  }
}

/** "fractions-and-decimals" as a name, for something we only know by its address. */
export function nameFromSlug(slug: string): string {
  const words = slug.replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
