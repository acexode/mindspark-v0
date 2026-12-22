import { describe, expect, it } from "vitest";
import { challengesUnder, challengeToOffer, withOffered } from "./links";
import { challengeStateOf, emptyChallengeState, finishChallenge, startChallenge } from "./state";

const CLASSES = ["SS1", "SS2", "SS3"];
const make = (id: string, classLevel: string, minutes: number, ...conceptIds: string[]) => ({ id, classLevel, minutes, stages: [{ conceptIds }] }) as never as Parameters<typeof challengesUnder>[0][number];
const tiles = make("tiles", "SS1", 20, "sec.mathematics.mensuration.area");
const trip = make("trip", "SS1", 15, "sec.mathematics.number.ratio", "sec.economics.money.budget");
const solar = make("solar", "SS2", 30, "sec.mathematics.mensuration.area", "sec.physics.electricity.power");
const all = [tiles, trip, solar];
const ids = (list: Array<{ id: string }>) => list.map((c) => c.id);

describe("challenges that use a subject or topic", () => {
  it.each([
    ["sec.mathematics", "SS2", ["solar", "trip", "tiles"]],
    ["sec.mathematics", "SS1", ["trip", "tiles"]],
    ["sec.mathematics.mensuration", "SS3", ["solar", "tiles"]],
    ["sec.mathematics.mens", "SS3", []],
    ["sec.biology", "SS3", []],
  ])("%s in %s", (id, classLevel, want) => expect(ids(challengesUnder(all, id, classLevel, CLASSES))).toEqual(want));
});

describe("offering one after a topic is mastered", () => {
  const topic = "sec.mathematics.mensuration";
  const under = challengesUnder(all, topic, "SS3", CLASSES);
  it("offers the first one never opened", () => {
    expect(challengeToOffer(under, topic, emptyChallengeState())?.id).toBe("solar");
    expect(challengeToOffer(under, topic, startChallenge(emptyChallengeState(), "solar", "2026-12-22T10:00:00Z"))?.id).toBe("tiles");
  });
  it("offers once, and remembers that through a finished run", () => {
    const state = withOffered(startChallenge(emptyChallengeState(), "solar", "2026-12-22T10:00:00Z"), topic);
    expect(challengeToOffer(under, topic, state)).toBeNull();
    const after = finishChallenge(state, { challengeId: "solar" } as never);
    expect(challengeStateOf({ challenges: after }).offered).toEqual([topic]);
    expect(challengeToOffer(under, "sec.mathematics.number", after)?.id).toBe("tiles");
  });
});
