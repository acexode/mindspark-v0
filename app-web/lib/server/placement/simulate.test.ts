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
 * each kind lands, with the passage and, for comparison, without it.
 */
const RUNS = 400;
const KNOWS = 0.92;

interface Kind {
  name: string;
  /** How many stops of this track the student truly knows. */
  knows: (track: PlacementTrack, rng: Rng) => number;
  /** How often they own up to not having learnt something. */
  honest: number;
  /** Knows the lessons as said above, but cannot yet answer from a passage. */
  cannotRead?: boolean;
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
  { name: "Finished it, cannot read a passage", knows: upTo(-1), honest: 0.6, cannotRead: true },
  { name: "Finished it, cannot read, never owns up", knows: upTo(-1), honest: 0, cannotRead: true },
  { name: "Knows it all", knows: (t) => t.stops.length, honest: 0.6 },
];

function sit(tracks: PlacementTrack[], kind: Kind, rng: Rng) {
  const truth = new Set(tracks.flatMap((t) => t.stops.slice(0, kind.knows(t, rng)).filter((s) => !(kind.cannotRead && readingIds.has(s.subtopicId))).map((s) => s.subtopicId)));
  const answers: PlacementAnswer[] = [];
  for (let next = nextStop(tracks, answers); next; next = nextStop(tracks, answers)) {
    const known = truth.has(next.stop.subtopicId);
    const outcome = known ? (rng() < KNOWS ? "right" : "wrong") : rng() < kind.honest ? "not-learnt" : rng() < 0.25 ? "right" : "wrong";
    answers.push({ q: `q${answers.length}`, sub: next.stop.subtopicId, outcome });
  }
  return { answers, truth, places: placeAll(tracks, answers) };
}

function measure(tracks: PlacementTrack[], kind: Kind) {
  const total = { questions: 0, truth: 0, start: 0, tooFar: 0, tooEarly: 0, readingAsked: 0, readingRight: 0 };
  for (let run = 0; run < RUNS; run++) {
    const { answers, truth, places } = sit(tracks, kind, seededRng(`${kind.name}:${run}`));
    expect(answers.length).toBeLessThanOrEqual(MAX_QUESTIONS);
    total.questions += answers.length;
    for (const p of places) {
      p.track.stops.forEach((stop, i) => {
        const [knows, past, reading] = [truth.has(stop.subtopicId), i < p.start, readingIds.has(stop.subtopicId)];
        total.truth += Number(knows);
        total.start += Number(past);
        total.tooFar += Number(past && !knows);
        total.tooEarly += Number(knows && !past);
        if (reading && stop.band < 0) {
          total.readingAsked++;
          total.readingRight += Number(past === knows);
        }
      });
    }
  }
  const mean = (n: number) => Math.round((n / RUNS) * 10) / 10;
  return { questions: mean(total.questions), knows: mean(total.truth), placedPast: mean(total.start), skippedInError: mean(total.tooFar), repeated: mean(total.tooEarly), readingPlacedRight: total.readingAsked ? `${Math.round((100 * total.readingRight) / total.readingAsked)}%` : "-" };
}

/** The check as it was before it had a passage: reading lessons placed by the lessons beside them. */
const withoutPassages = (tracks: PlacementTrack[]): PlacementTrack[] =>
  tracks.map((t) => ({ ...t, stops: t.stops.map((s) => (s.passage ? { ...s, askable: false, passage: undefined } : s)) }));

const placed = getSubjects("secondary").flatMap((subject) =>
  PLACEMENT_CLASSES.map((classLevel) => ({ subject: subject.name, classLevel, tracks: tracksFor(subject, classLevel) })).filter((s) => canPlace(s.tracks)),
);

/** Every lesson that only a passage can test, in either class. */
const readingIds = new Set(placed.flatMap((s) => s.tracks.flatMap((t) => t.stops.filter((stop) => stop.passage).map((stop) => stop.subtopicId))));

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
      if (tracks.some((t) => t.stops.some((s) => s.passage))) {
        console.log("the same students, without the passage");
        console.table(Object.fromEntries(KINDS.map((kind) => [kind.name, measure(withoutPassages(tracks), kind)])));
      }
    }
    for (const row of Object.values(rows)) {
      expect(row.questions).toBeGreaterThanOrEqual(8);
      // Skipping something unknown is the costly mistake: under two lessons a subject on average, guessers included.
      expect(row.skippedInError).toBeLessThan(2);
    }
    const finished = rows["Finished the class before"]!;
    expect(Math.abs(finished.placedPast - finished.knows)).toBeLessThanOrEqual(2);
  });

  it("asks a passage in English only, and places reading better for it", () => {
    const reading = placed.filter((s) => s.tracks.some((t) => t.stops.some((stop) => stop.passage)));
    expect(reading.map((s) => s.classLevel)).toEqual(["JSS2", "JSS3"]);
    for (const { tracks, classLevel } of reading) {
      const right = (t: PlacementTrack[], name: string) => parseInt(measure(t, KINDS.find((k) => k.name === name)!).readingPlacedRight, 10);
      for (const name of ["Finished it, cannot read a passage", "Finished it, cannot read, never owns up"]) {
        expect(right(tracks, name)).toBeGreaterThanOrEqual(75);
        expect(right(tracks, name), `${classLevel}, ${name}`).toBeGreaterThan(right(withoutPassages(tracks), name) + 25);
      }
      // Readers are not held back for it.
      expect(right(tracks, "Finished the class before")).toBeGreaterThanOrEqual(90);
    }
  });
});
