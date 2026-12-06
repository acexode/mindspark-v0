import { describe, expect, it } from "vitest";
import { bestMatch, type Candidate } from "./reference";

const subtopics: Candidate<string>[] = [
  { value: "heart-failure", names: ["Heart failure", "Cardiovascular system"] },
  { value: "heart-sounds", names: ["Heart sounds", "Cardiovascular system"] },
  { value: "kidney-filtration", names: ["Glomerular filtration", "Renal physiology"] },
];

describe("bestMatch", () => {
  it("finds the subtopic that covers the topic's words", () => {
    expect(bestMatch("heart failure", subtopics)?.value).toBe("heart-failure");
    expect(bestMatch("the glomerular filtration", subtopics)?.value).toBe("kidney-filtration");
  });

  it("does not match a subtopic that only shares part of a short topic", () => {
    expect(bestMatch("heart attack", subtopics)).toBeNull();
  });

  it("returns nothing for an unrelated or empty topic", () => {
    expect(bestMatch("medieval poetry", subtopics)).toBeNull();
    expect(bestMatch("the of a", subtopics)).toBeNull();
  });
});
