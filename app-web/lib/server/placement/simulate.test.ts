import { describe, expect, it, vi } from "vitest";
import { getSubjects } from "@/lib/content/loader";
import { canPlace, MAX_QUESTIONS, nextStop } from "@/lib/domain/placement/check";
import { placeAll } from "@/lib/domain/placement/place";
import { PLACEMENT_CLASSES } from "@/lib/domain/placement/state";
import type { PlacementAnswer, PlacementTrack } from "@/lib/domain/placement/types";
import { seededRng, type Rng } from "@/lib/domain/utme/random";
import { tracksFor } from "./service";

vi.mock("server-only", () => ({}));

/**
 * Students whose true knowledge we set, on the real tracks. What they know they get right 92% of the time; what they do
 * not know they own up to 60% of the time and otherwise guess, one in four. Run with PLACEMENT_TABLE=1 to print where
 * each kind lands.
 */
const RUNS = 400;
const KNOWS = 0.92;

interface Kind {
  name: string;
  /** How many stops of this track the student truly knows. */
  knows: (track: PlacementTrack, rng: Rng) => number;
  /** How often they own up to not having learnt something. */
  honest: number;
}

const upTo = (band: number) => (t: PlacementTrack) => t.stops.filter((s) => s.band <= band).length;
const KINDS: Kind[] = [
  { name: "Knows nothing yet", knows: () => 0, honest: 0.6 },
  { name: "Guesses everything", knows: () => 0, honest: 0 },
  { name: "Halfway through JSS1", knows: (t) => Math.floor(t.stops.filter((s) => s.band === Math.min(...t.stops.map((x) => x.band)) && s.band < 0).length / 2), honest: 0.6 },
  { name: "Two classes behind", knows: upTo(-2), honest: 0.6 },
  { name: "Finished the class before", knows: upTo(-1), honest: 0.6 },
  { name: "Finished it, never owns up", knows: upTo(-1), honest: 0 },
  { name: "Patchy", knows: (t, rng) => Math.max(0, upTo(-1)(t) - Math.floor(rng() * 4)), honest: 0.6 },
  { name: "Well into this class", knows: (t) => upTo(-1)(t) + Math.ceil(t.stops.filter((s) => s.band === 0).length / 2), honest: 0.6 },
  { name: "Knows it all", knows: (t) => t.stops.length, honest: 0.6 },
];

function sit(tracks: PlacementTrack[], kind: Kind, rng: Rng) {
  const truth = new Map(tracks.map((t) => [t.topicId, kind.knows(t, rng)]));
  const answers: PlacementAnswer[] = [];
  for (let next = nextStop(tracks, answers); next; next = nextStop(tracks, answers)) {
    const known = next.track.stops.indexOf(next.stop) < truth.get(next.track.topicId)!;
    const outcome = known ? (rng() < KNOWS ? "right" : "wrong") : rng() < kind.honest ? "not-learnt" : rng() < 0.25 ? "right" : "wrong";
    answers.push({ q: `q${answers.length}`, sub: next.stop.subtopicId, outcome });
  }
  return { answers, truth, places: placeAll(tracks, answers) };
}

function measure(tracks: PlacementTrack[], kind: Kind) {
  const total = { questions: 0, truth: 0, start: 0, tooFar: 0, tooEarly: 0 };
  for (let run = 0; run < RUNS; run++) {
    const { answers, truth, places } = sit(tracks, kind, seededRng(`${kind.name}:${run}`));
    expect(answers.length).toBeLessThanOrEqual(MAX_QUESTIONS);
    total.questions += answers.length;
    for (const p of places) {
      const knows = truth.get(p.track.topicId)!;
      total.truth += knows;
      total.start += p.start;
      total.tooFar += Math.max(0, p.start - knows);
      total.tooEarly += Math.max(0, knows - p.start);
    }
  }
  const mean = (n: number) => Math.round((n / RUNS) * 10) / 10;
  return { questions: mean(total.questions), knows: mean(total.truth), placedPast: mean(total.start), skippedInError: mean(total.tooFar), repeated: mean(total.tooEarly) };
}

const placed = getSubjects("secondary").flatMap((subject) =>
  PLACEMENT_CLASSES.map((classLevel) => ({ subject: subject.name, classLevel, tracks: tracksFor(subject, classLevel) })).filter((s) => canPlace(s.tracks)),
);

describe("where students of known level land", () => {
  it("covers at least two subjects in both classes", () => {
    expect(new Set(placed.map((s) => s.subject)).size).toBeGreaterThanOrEqual(2);
    expect(placed.length).toBeGreaterThanOrEqual(4);
  });

  it.each(placed)("$subject, $classLevel", ({ subject, classLevel, tracks }) => {
    const stops = tracks.reduce((n, t) => n + t.stops.length, 0);
    const rows = Object.fromEntries(KINDS.map((kind) => [kind.name, measure(tracks, kind)]));
    if (process.env.PLACEMENT_TABLE) {
      console.log(`${subject} ${classLevel}: ${stops} subtopics`);
      console.table(rows);
    }
    for (const row of Object.values(rows)) {
      expect(row.questions).toBeGreaterThanOrEqual(8);
      // Skipping something unknown is the costly mistake: under two lessons a subject on average, guessers included.
      expect(row.skippedInError).toBeLessThan(2);
    }
    const finished = rows["Finished the class before"]!;
    expect(Math.abs(finished.placedPast - finished.knows)).toBeLessThanOrEqual(2);
  });
});
