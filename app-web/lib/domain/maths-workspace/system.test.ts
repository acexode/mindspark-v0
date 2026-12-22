import { describe, expect, it } from "vitest";
import { checkWork, type CheckableProblem } from "./check";
import { readSystem, systemHint, systemLeaks } from "./system";
import { lettersWanted, pairValues, systemStart } from "./system-question";

const START = "2x+y=7,\\quad x-y=2";
const system = (start = START, find?: string[]): CheckableProblem => ({ kind: "system", start, find });
const check = (lines: string[], start = START, find?: string[]) => checkWork(system(start, find), lines);

describe("a sound line is never called wrong", () => {
  it.each([
    ["elimination", ["3x=9", "x=3", "3-y=2", "y=1"]],
    ["both equations copied out", ["2x+y=7,x-y=2", "(2x+y)+(x-y)=7+2", "3x=9", "x=\\frac{9}{3}=3", "2(3)+y=7", "6+y=7", "y=7-6", "y=1"]],
    ["substitution", ["y=7-2x", "x-(7-2x)=2", "x-7+2x=2", "3x-7=2", "3x=9", "x=3", "y=7-2(3)", "y=1"]],
    ["the other letter first", ["x=y+2", "2(y+2)+y=7", "2y+4+y=7", "3y=3", "y=1", "x=1+2", "x=3"]],
    ["numbered equations", ["2x+y=7\\quad(1)", "x-y=2\\quad(2)", "3x=9 \\ldots(3)", "x=3,\\ y=1"]],
    ["a multiplied equation", ["2x-2y=4", "4x+2y=14", "6x=18", "x=3\\text{ and }y=1"]],
    ["as a point", ["3x=9", "(x,y)=(3,1)"]],
    ["a check at the end", ["3x=9", "x=3", "y=1", "2(3)+1=7"]],
    ["taking the second from the first", ["2x+y-(x-y)=7-2", "x+2y=5", "3+2y=5", "2y=2", "y=1", "x=3"]],
  ])("%s", (_, lines) => {
    const work = check(lines);
    expect(work.lines.map((l) => l.status)).toEqual(lines.map(() => "ok"));
    expect(work.solved).toBe(true);
    expect(work.answer).toBe("x = 3,\\; y = 1");
  });

  it("holds for a few hundred worked systems, by elimination and by substitution, fractions included", () => {
    let seed = 5;
    const whole = (from: number, to: number) => {
      seed = (seed * 48271) % 2147483647;
      return from + (seed % (to - from + 1));
    };
    const term = (k: number, letter: string) => `${k < 0 ? "-" : "+"}${Math.abs(k)}${letter}`;
    let tried = 0;
    while (tried < 150) {
      const [a, b, c, d, e, f] = [whole(-9, 9), whole(-9, 9), whole(-20, 20), whole(-9, 9), whole(-9, 9), whole(-20, 20)] as const;
      const det = a * e - d * b;
      if (!a || !b || !d || !e || !det) continue;
      tried += 1;
      const start = `${term(a, "x").replace("+", "")}${term(b, "y")}=${c},\\quad ${term(d, "x").replace("+", "")}${term(e, "y")}=${f}`;
      const lines = [
        `${a * e}x${term(b * e, "y")}=${c * e}`,
        `${d * b}x${term(e * b, "y")}=${f * b}`,
        `${a * e}x-(${d * b}x)=${c * e}-(${f * b})`,
        `${det}x=${c * e - f * b}`,
        `x=\\frac{${c * e - f * b}}{${det}}`,
        `y=\\frac{${c}-(${a})x}{${b}}`,
        `${d}x+(${e})\\times\\frac{${c}-(${a})x}{${b}}=${f}`,
        `y=\\frac{${a * f - d * c}}{${det}}`,
      ];
      const work = check(lines, start);
      expect({ start, statuses: work.lines.map((l) => l.status) }).toEqual({ start, statuses: lines.map(() => "ok") });
    }
  });
});

describe("a line that has gone wrong is caught and named", () => {
  it.each([
    ["only the letters multiplied", ["4x+2y=7"], "one-side-only"],
    ["one term left out of the multiplying", ["4x+y=14"], "one-side-only"],
    ["a sign lost in rearranging", ["y=7+2x"], "sign-moved"],
    ["taking away a negative", ["x+0y=5"], "unequal-operation"],
    ["the number taken instead of added", ["3x=5"], "unequal-operation"],
    ["arithmetic", ["3x=10"], "arithmetic"],
    ["the bracket's minus", ["y=7-2x", "x-(7-2x)=2", "x-7-2x=2"], "bracket-sign"],
    ["the wrong undoing", ["3x=9", "x=9-3"], "wrong-inverse"],
    ["a pair that fits one equation", ["x=2,y=3"], "gained-solution"],
  ])("%s", (_, lines, kind) => {
    const work = check(lines);
    expect(work.firstProblem).toBe(lines.length - 1);
    expect(work.lines.at(-1)!.slip?.kind).toBe(kind);
    expect(work.solved).toBe(false);
  });

  it("says which equation a wrong pair fits, and never the right values", () => {
    const message = check(["x=2,y=3"]).lines[0]!.message!;
    expect(message).toContain("fit the first equation but not the second");
    expect(message).not.toMatch(/= ?3|= ?1/);
  });
  it("holds the lines after it", () => {
    expect(check(["3x=10", "x=3"]).lines.map((l) => l.status)).toEqual(["wrong", "waiting"]);
  });
});

describe("when the work is finished", () => {
  it("needs both letters, unless the question asks for one", () => {
    expect(check(["3x=9", "x=3"]).solved).toBe(false);
    expect(check(["3x=9", "x=3"], START, ["x"])).toMatchObject({ solved: true, answer: "x = 3" });
    expect(check(["y=1"], START, ["x"]).solved).toBe(false);
  });
  it("does not take working for an answer", () => {
    expect(check(["y=7-2x"]).solved).toBe(false);
    expect(check(["x=3,y=7-2x"]).solved).toBe(false);
  });
  it("says so when a line can't be read or checked", () => {
    expect(check(["3x"]).lines[0]!.status).toBe("unreadable");
    expect(check(["x+z=4"]).lines[0]!.status).toBe("unchecked");
  });
});

describe("reading the question", () => {
  it.each([
    ["Solve $2x + y = 11$ and $x - y = 1$.", ["2x + y = 11", "x - y = 1"]],
    ["Solve $\\begin{cases}2x+y=11\\\\x-y=1\\end{cases}$", ["\\begin{cases}2x+y=11\\\\x-y=1\\end{cases}"]],
    ["Find the values of x and y respectively if 2x + y = 11 and x − y − 1 = 0", []],
    ["Solve simultaneously: 2x + y = 11, x - y = 1", []],
  ])("%s", (text, segments) => {
    expect(readSystem(systemStart(text, segments)!)?.solution).toEqual({ x: 4, y: 3 });
  });
  it.each([
    ["curves", "Solve x² + y = 5 and y − 7x = 3"],
    ["parallel lines", "Solve x + y = 5 and x + y = 7"],
    ["the same line twice", "Solve x + y = 5 and 2x + 2y = 10"],
    ["three letters", "Solve x + y = 5 and y + z = 7"],
    ["one equation", "Solve x + y = 5"],
  ])("leaves out %s", (_, text) => expect(systemStart(text, [])).toBeNull());

  it("reads the answer key's pair however it is written", () => {
    for (const key of ["$x = 4, y = 3$", "(4, 3)", "$(x,y)=(4,3)$", "4, 3", "y = 3 and x = 4"]) expect(pairValues(key, ["x", "y"])).toEqual({ x: 4, y: 3 });
    expect(pairValues("x = 2½, y = 3⅓", ["x", "y"])!.x).toBe(2.5);
    expect(pairValues("7", ["x", "y"])).toBeNull();
  });
  it("knows which letter is wanted", () => {
    expect(lettersWanted("find the value of $y$.", ["x", "y"])).toEqual(["y"]);
    expect(lettersWanted("Find the values of x and y", ["x", "y"])).toEqual(["x", "y"]);
    expect(lettersWanted("find (x + y)", ["x", "y"])).toEqual(["x", "y"]);
  });
});

describe("hints", () => {
  it("point to the next move and never give a value", () => {
    expect(systemHint(START, [])).toContain("Add the two equations");
    expect(systemHint("2x+3y=5,\\quad 2x-y=1", [])).toContain("Take one equation from the other");
    expect(systemHint(START, ["y=7-2x"])).toContain("into the other equation");
    expect(systemHint(START, ["3x=9"])).toContain("only one letter");
    expect(systemHint(START, ["3x=9", "x=3"])).toContain("solve for $y$");
    expect(systemHint("2x+3y=5,\\quad 5x+7y=1", [])).toContain("multiply the first equation by $7$ and the second by $3$");
  });
  it("spot a tutor reply that states a value", () => {
    expect(systemLeaks("So $x = 3$. Now find $y$.", { x: 3, y: 1 })).toBe(true);
    expect(systemLeaks("Try $3x = 9$ next.", { x: 3, y: 1 })).toBe(false);
    expect(systemLeaks("Write $x = 3 - y$ first.", { x: 3, y: 1 })).toBe(false);
  });
});
