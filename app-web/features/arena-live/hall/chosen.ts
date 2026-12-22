import type { LiveSubject } from "./world-setup";

/** A subject and perhaps a topic brought along to the Arena, from the end of a practice session. */
export interface Chosen {
  subjectId: string;
  topicId?: string;
  name: string;
  /** Carries it from page to page: "?subject=mathematics&topic=algebra". */
  query: string;
}

const slugOf = (id: string) => id.split(".").at(-1)!;

/** Reads the choice from an address. Slugs or whole ids; anything a game cannot be about is left out. */
export function readChosen(subjects: readonly LiveSubject[], query: { subject?: string; topic?: string }): Chosen | undefined {
  const find = <T extends { id: string }>(list: readonly T[], want?: string) => list.find((x) => want && (x.id === want || slugOf(x.id) === want));
  const subject = find(subjects, query.subject);
  if (!subject) return undefined;
  const topic = find(subject.topics, query.topic);
  return {
    subjectId: subject.id,
    topicId: topic?.id,
    name: topic ? `${subject.name}: ${topic.name}` : subject.name,
    query: `?subject=${slugOf(subject.id)}${topic ? `&topic=${slugOf(topic.id)}` : ""}`,
  };
}
