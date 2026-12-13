import { describe, expect, it } from "vitest";
import { speakParagraph, splitSentences, textToSpeech, visibleText } from "./text";

describe("textToSpeech", () => {
  it("drops emphasis, speaks inline maths and expands abbreviations", () => {
    expect(textToSpeech("Solve **carefully**: $2x + 3 = 7$, e.g. subtract 3.")).toBe(
      "Solve carefully: 2 x plus 3 equals 7, for example, subtract 3.",
    );
  });

  it("reads maths written with symbols in plain text", () => {
    expect(textToSpeech("Area = 5 × 4 m² at 25°C")).toBe("Area = 5 times 4 m squared at 25 degrees Celsius");
    expect(textToSpeech("Buy for ₦18,000. Or ₦2.50: 1/4 off, or 66⅔% (0.666…).")).toBe("Buy for 18,000 naira. Or 2.50 naira: 1 over 4 off, or 66 and two thirds% (0.666 ).");
  });
});

describe("splitSentences", () => {
  it("splits at sentence ends but not at decimals, inside maths or after e.g.", () => {
    expect(splitSentences("The value is 3.5 m. Then $x = 2.5. Y$ holds. Next e.g. This one. Done!")).toEqual([
      "The value is 3.5 m.",
      "Then $x = 2.5. Y$ holds.",
      "Next e.g. This one.",
      "Done!",
    ]);
  });

  it("ends a sentence at a line break", () => {
    expect(splitSentences("- A fraction is part of a whole\n- A decimal uses tenths")).toEqual([
      "- A fraction is part of a whole",
      "- A decimal uses tenths",
    ]);
  });
});

describe("speakParagraph", () => {
  it("gives the visible text of a sentence without maths, so it can be highlighted", () => {
    expect(speakParagraph("A *cell* is small. It has $n^2$ parts.")).toEqual([
      { speech: "A cell is small.", mark: "A cell is small." },
      { speech: "It has n squared parts." },
    ]);
  });

  it("strips the line breaks MathText renders as <br>", () => {
    expect(visibleText("one\ntwo")).toBe("onetwo");
  });
});
