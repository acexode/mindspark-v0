import { describe, expect, it } from "vitest";
import { headingOf, outlineDocument } from "./outline";

const para = (topic: string) => `${topic} `.repeat(30).trim() + ".";

const REPORT = [
  "DESIGN AND CONSTRUCTION OF A SOLAR-POWERED WATER PUMP",
  "A project submitted to the Department of Mechanical Engineering.",
  "ABSTRACT",
  para("This project designs a small solar pump for farms"),
  "TABLE OF CONTENTS",
  "Chapter One ........ 1",
  "CHAPTER ONE",
  "INTRODUCTION",
  "1.1 Background of the Study",
  para("Farmers in Kano depend on petrol pumps for irrigation"),
  "1.2 Statement of the Problem",
  para("Fuel prices rose sharply and pumps are costly to run"),
  "CHAPTER THREE",
  "METHODOLOGY",
  para("We sized the panel using the daily water demand of one hectare"),
  "3.1 Sampling technique",
  para("Twenty farms were chosen at random from the cooperative list"),
  "The recommendations are:",
  "1. Increase funding for farmers",
  "REFERENCES",
  "Adamu, S. (2019). Solar irrigation in Northern Nigeria. Journal of Energy, 4(2), 11-19.",
].join("\n");

describe("headingOf", () => {
  it.each([
    ["CHAPTER ONE", "Chapter One"],
    ["Chapter 3: Methodology", "Chapter 3: Methodology"],
    ["1.1 Background of the Study", "1.1 Background of the Study"],
    ["METHODOLOGY", "Methodology"],
    ["Literature Review", "Literature Review"],
    ["## Results", "Results"],
    ["4 Results And Discussion", "4 Results And Discussion"],
  ])("reads %s as a heading", (line, title) => {
    expect(headingOf(line)).toBe(title);
  });

  it.each([
    "The farmers were happy with the results.",
    "1. Increase funding for farmers",
    "we measured the flow rate,",
    "This is a long sentence that goes on and on about the pump design without any heading at all in it really",
  ])("leaves prose alone: %s", (line) => {
    expect(headingOf(line)).toBeNull();
  });
});

describe("outlineDocument", () => {
  const sections = outlineDocument(REPORT);
  const titles = sections.map((s) => s.title);

  it("finds the report's headings and joins a bare chapter line to its title", () => {
    expect(titles).toContain("Abstract");
    expect(titles).toContain("1.1 Background of the Study");
    expect(titles).toContain("1.2 Statement of the Problem");
    expect(titles.some((t) => /Methodology/.test(t))).toBe(true);
  });

  it("gives every section an id in order", () => {
    expect(sections.map((s) => s.id)).toEqual(sections.map((_, i) => `s${i + 1}`));
  });

  it("does not question references or the contents page", () => {
    expect(sections.find((s) => s.title === "References")?.askable).toBe(false);
    expect(sections.filter((s) => /contents/i.test(s.title)).every((s) => !s.askable)).toBe(true);
    expect(sections.find((s) => s.title === "Abstract")?.askable).toBe(true);
  });

  it("keeps a numbered list item inside its section", () => {
    expect(titles).not.toContain("1. Increase funding for farmers");
  });

  it("cuts a document without headings into named parts", () => {
    const plain = Array.from({ length: 8 }, (_, i) => para(`Paragraph ${i} talks about water`)).join("\n\n");
    const parts = outlineDocument(plain.repeat(4));
    expect(parts.length).toBeGreaterThan(1);
    expect(parts[0].title).toMatch(/^Part 1: “Paragraph 0/);
    expect(parts.every((p) => p.askable)).toBe(true);
  });
});

describe("the title page", () => {
  it("folds the lines before the first heading into a title page the panel does not question", () => {
    const sections = outlineDocument(REPORT);
    expect(sections[0].title).toBe("Title page");
    expect(sections[0].askable).toBe(false);
    expect(sections.some((s) => s.askable && /submitted to the Department/.test(s.title))).toBe(false);
  });
});
