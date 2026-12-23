import type { TopicPlace } from "./place";
import type { PlacementAnswer } from "./types";

/** "A", "A and B", "A, B and C". */
export function listOf(names: readonly string[]): string {
  if (names.length < 2) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** Why a topic starts where it does, in words a twelve-year-old can check against what they just did. */
export function reasonFor(place: TopicPlace, answers: readonly PlacementAnswer[]): string {
  const { track, start, standing } = place;
  const name = (i: number) => track.stops[i]?.name ?? "";
  const here = name(start);
  const rightBefore = listOf(standing.right.filter((i) => i < start).map(name));
  const toldUsNew = (i: number) => answers.some((a) => a.sub === track.stops[i]?.subtopicId && a.outcome === "not-learnt");

  switch (place.reason) {
    case "all-past":
      return `You were right on ${listOf(standing.right.map(name))}, so nothing here has to come first. Come back to it any time.`;
    case "after-right": {
      const because = rightBefore ? `You were right on ${rightBefore}, so we start you at ${here}.` : `We start you at ${here}.`;
      return standing.wall === start && toldUsNew(start) ? `${because} You told us it is new to you.` : because;
    }
    case "gap":
      return `You were right on ${listOf(standing.right.filter((i) => i > start).map(name))}. ${here} comes before it and needs another look, so we start there.`;
    case "reading":
      return `You were right on ${listOf(standing.right.map(name))}. Answering from a passage needs another look, so we start at ${here}.`;
    case "unsure":
      return `You were right on ${listOf(standing.right.map(name))}, but a few others got away. Starting at ${here} makes sure nothing is missed.`;
    case "new-this-year":
      return `This topic is new this year, so everyone starts at ${here}.`;
    case "not-asked":
      return `We did not ask about this one, so it starts at the beginning, with ${here}.`;
    case "from-beginning":
      return standing.missed.every(toldUsNew)
        ? `You told us this is new to you, so we start with ${here} and build up from there.`
        : `We start with ${here}. The rest of the topic is built on it.`;
  }
}

export type PlacementTone = "ahead" | "partway" | "beginning";

/** How the result greets the student. Never a level, a score or a comparison. */
export function toneOf(places: readonly TopicPlace[]): PlacementTone {
  if (places.every((p) => p.start === 0)) return "beginning";
  const first = places.find((p) => p.start < p.track.stops.length);
  return !first || first.track.stops[first.start]!.band === 0 ? "ahead" : "partway";
}
