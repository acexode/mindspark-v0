import { describe, expect, it } from "vitest";
import { levelProgress } from "./level";

describe("levelProgress", () => {
  it("starts at level 1 with no XP", () => {
    expect(levelProgress(0)).toEqual({ level: 1, into: 0, toNext: 250, percent: 0 });
  });
  it("moves up a level every 250 XP", () => {
    expect(levelProgress(250).level).toBe(2);
    expect(levelProgress(1_240)).toEqual({ level: 5, into: 240, toNext: 10, percent: 96 });
  });
  it("never goes negative", () => {
    expect(levelProgress(-40).level).toBe(1);
  });
});
