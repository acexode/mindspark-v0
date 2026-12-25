import { describe, expect, it } from "vitest";
import { dataCost, firstDataCost, firstTopicCost, sizeText } from "./sizes";
import { contentsLine, deviceWord, listNames, problemLine, sentLine, waitingLine } from "./wording";

describe("sizes", () => {
  it.each([
    [0, "1 KB"],
    [11_300, "11 KB"],
    [748_000, "750 KB"],
    [999_000, "1 MB"],
    [1_240_000, "1.2 MB"],
    [12_400_000, "12 MB"],
  ])("%i bytes is %s", (bytes, words) => expect(sizeText(bytes)).toBe(words));

  it("compares the cost with a photo", () => {
    expect(dataCost(750_000)).toBe("About 750 KB, less than one photo");
    expect(dataCost(3_100_000)).toBe("About 3.1 MB, about one photo");
    expect(dataCost(9_000_000)).toBe("About 9 MB, about 3 photos");
  });
});

it("is honest about what the first save brings with it", () => {
  expect(firstTopicCost(64_000, "phone")).toBe("64 KB, and up to 1 MB once to set up this phone.");
  expect(firstDataCost(500_000)).toBe("Up to 1.5 MB, less than one photo. 1 MB of that is needed only once.");
});

describe("what the student is holding", () => {
  it.each([
    ["Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36", 5, "phone"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)", 5, "phone"],
    ["Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 Chrome/120 Safari/537.36", 5, "tablet"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", 5, "tablet"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", 0, "laptop"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36", 0, "laptop"],
    ["something else", 0, "device"],
  ])("%s", (userAgent, touchPoints, word) => expect(deviceWord({ userAgent, touchPoints })).toBe(word));
});

describe("the words of coming back", () => {
  const sent = { answers: 12, lessons: 0, xp: 85, opened: ["Fractions"] };
  it("says what was sent and what it did", () => {
    expect(sentLine(sent, { xp: true })).toBe("12 answers sent. +85\u00a0XP. Fractions is open now.");
    expect(sentLine({ answers: 1, lessons: 2, xp: 0, opened: ["Fractions", "Sets"] }, { xp: true })).toBe("1 answer and 2 lessons sent. Fractions and Sets are open now.");
  });
  it("shows no XP to students who are not shown any", () => expect(sentLine(sent, { xp: false })).not.toContain("XP"));
  it("counts what waits", () => {
    expect(waitingLine(1, "phone")).toMatch(/^1 thing you did is kept on this phone/);
    expect(waitingLine(3, "phone")).toMatch(/^3 things you did are kept/);
  });
  it("leaves out an empty part", () => {
    expect(contentsLine({ lessons: 0, questions: 1 })).toBe("1 question");
    expect(listNames(["A", "B", "C"])).toBe("A, B and C");
  });
  it("never uses our own words for it, a long dash or an exclamation mark", () => {
    const said = [sentLine(sent, { xp: true }), waitingLine(3, "phone"), ...(["full", "network", "signed-out"] as const).map((p) => problemLine(p, "phone"))].join(" ");
    expect(said).not.toMatch(/sync|cache|pack|queue|—|!/i);
  });
});
