import { describe, expect, it } from "vitest";
import { disowns, quickCheck } from "./quick-check";
import { prepare } from "./text";

const spec = {
  points: [{ id: "kp1", text: "The back bearing differs by 180 degrees.", accept: ["back bearing", "add 180"] }],
  errors: [{ text: "Back bearing is 360 minus the bearing", detect: ["back bearing is 360 minus"], correction: "Add or subtract 180.", keyPoint: "kp1" }],
} as unknown as Parameters<typeof quickCheck>[0];

describe("quick check: a sentence that rejects a mistake is not the student's mistake", () => {
  it("flags the claim when the student makes it", () => {
    expect(quickCheck(spec, "The back bearing is 360 minus the bearing.").incorrect).toHaveLength(1);
  });

  it.each([
    "A common mistake is to say the back bearing is 360 minus the bearing; you add 180.",
    "Some people think the back bearing is 360 minus the bearing, but they are wrong.",
    "It is incorrect to say the back bearing is 360 minus the bearing.",
    "Students say the back bearing is 360 minus the bearing, which is a myth.",
  ])("does not flag: %s", (answer) => {
    expect(quickCheck(spec, answer).incorrect).toHaveLength(0);
  });

  it("still credits key points in a disowning sentence", () => {
    const marking = quickCheck(spec, "A common mistake is to say the back bearing is 360 minus the bearing; you add 180.");
    expect(marking.points[0]?.status).toBe("covered");
  });

  it("recognises disowning words after stemming", () => {
    expect(disowns(prepare("those are mistakes"))).toBe(true);
    expect(disowns(prepare("the back bearing is 250"))).toBe(false);
  });
});
