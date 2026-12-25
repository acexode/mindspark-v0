import type { SavedTopic } from "./device";

export interface SavedSubject {
  subject: SavedTopic["subject"];
  topics: SavedTopic[];
  bytes: number;
}

/** What is saved, a subject at a time, each in the order it is taught. */
export function bySubject(saved: readonly SavedTopic[]): SavedSubject[] {
  const groups = new Map<string, SavedSubject>();
  for (const topic of saved) {
    const group = groups.get(topic.subject.id) ?? { subject: topic.subject, topics: [], bytes: 0 };
    group.topics.push(topic);
    group.bytes += topic.bytes;
    groups.set(topic.subject.id, group);
  }
  return [...groups.values()]
    .map((group) => ({ ...group, topics: group.topics.sort((a, b) => a.topic.order - b.topic.order) }))
    .sort((a, b) => a.subject.name.localeCompare(b.subject.name));
}
