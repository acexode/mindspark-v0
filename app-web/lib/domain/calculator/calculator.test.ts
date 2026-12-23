import { describe, expect, it } from "vitest";
import { degreesMinutes, exactParts, mixedNumber, show, type Rounding } from "./format";
import { read } from "./read";
import type { AngleMode, Token } from "./types";

/** "sin 30 + 2^-1" → tokens, for tests only. Longest names first. */
const NAMES = ["sin⁻¹", "cos⁻¹", "tan⁻¹", "root", "sin", "cos", "tan", "log", "ln", "⁻¹"];
const typed = (text: string): Token[] => {
  const out: Token[] = [];
  let s = text.replace(/-/g, "−").replace(/\*/g, "×").replace(/\//g, "÷");
  while (s) {
    if (s[0] === " ") s = s.slice(1);
    else {
      const t = NAMES.find((n) => s.startsWith(n)) ?? s[0];
      out.push(t);
      s = s.slice(t.length);
    }
  }
  return out;
};
const get = (text: string, mode: AngleMode = "deg") => read(typed(text), mode);
const says = (text: string, mode: AngleMode = "deg", rounding: Rounding = "full") => {
  const r = get(text, mode);
  if (!r.answer) return r.error?.message;
  const s = show(r.answer.value, rounding);
  return s.exp === null ? s.text : `${s.text}e${s.exp}`;
};
const exact = (text: string, mode: AngleMode = "deg") =>
  exactParts(get(text, mode).answer?.value.x ?? null)
    ?.map((p, i) => `${i || p.sign === "−" ? p.sign : ""}${p.top}${p.bottom ? `/${p.bottom}` : ""}`)
    .join("") ?? null;

describe("the calculator reads a sum as it is written", () => {
  it.each([
    ["1+2*3", "7"],
    ["(1+2)*3", "9"],
    ["8-3-2", "3"],
    ["24/4/2", "3"],
    ["-3²", "−9"],
    ["(-3)²", "9"],
    ["2^3^2", "512"],
    ["2^-1", "0.5"],
    ["2^3*4", "32"],
    ["2*-3", "−6"],
    ["2^10-1", "1,023"],
    ["sin30+cos60", "1"],
    ["sin(30+60)", "1"],
    ["sin30cos60", "0.25"],
    ["sin²30", "0.25"],
    ["sin²30+cos²30", "1"],
    ["(sin30)²", "0.25"],
    ["sin(30)²", "0.25"],
    ["tan45*2", "2"],
    ["2sin30", "1"],
    ["2(3+4)", "14"],
    ["(1+1)(2+3)", "10"],
    ["1/2π", "0.1591549431"],
    ["6/2(1+2)", "1"],
    ["√16+9", "13"],
    ["√(16+9)", "5"],
    ["2√9", "6"],
    ["∛27", "3"],
    ["∛-8", "−2"],
    ["3root8", "2"],
    ["8^(2/3)", "4"],
    ["(-8)^(1/3)", "−2"],
    ["5!", "120"],
    ["5C2", "10"],
    ["5P2", "20"],
    ["2*5C2", "20"],
    ["4⁻¹", "0.25"],
    ["200*10%", "20"],
    ["3E8", "300,000,000"],
    ["6.02E23*2", "1.204e24"],
    ["1.6E-19", "1.6e−19".replace("−", "-")],
    ["3(4+5", "27"],
    ["log1000", "3"],
    ["log2+log5", "1"],
    ["ln e", "1"],
    ["log10²", "2"],
  ])("%s = %s", (sum, answer) => expect(says(sum)).toBe(answer));

  it("leaves no binary dust", () => {
    expect(says("0.1+0.2")).toBe("0.3");
    expect(says("0.1+0.2-0.3")).toBe("0");
    expect(says("√2²-2")).toBe("0");
    expect(says("cos90")).toBe("0");
    expect(says("sin180")).toBe("0");
    expect(says("sinπ", "rad")).toBe("0");
    expect(says("1/3*3")).toBe("1");
    expect(says("√7*√7")).toBe("7");
  });

  it("shows how it read 1 ÷ 2π, and what a power or a root covers", () => {
    expect(get("1/2π").implied).toEqual([{ from: 2, to: 4 }]);
    expect(get("1/2*3").implied).toEqual([]);
    expect(get("2^(1+2)+5").raised).toEqual([{ from: 2, to: 7 }]);
    expect(get("2^").raised).toEqual([{ from: 2, to: 2 }]);
    expect(get("√16+9").rooted).toEqual([{ from: 1, to: 3 }]);
    expect(get("√(1").rooted).toEqual([{ from: 1, to: 3 }]);
  });
});

describe("exact answers", () => {
  it.each([
    ["1/3+1/4", "7/12"],
    ["0.35", "7/20"],
    ["√12", "2√3"],
    ["√(1/2)", "√2/2"],
    ["1/√3", "√3/3"],
    ["1/(2+√3)", "2−√3"],
    ["sin60", "√3/2"],
    ["cos45", "√2/2"],
    ["tan60", "√3"],
    ["tan15", "2−√3"],
    ["sin240", "−√3/2"],
    ["cos120", "−1/2"],
    ["π*3²/2", "9π/2"],
    ["1/π", "1/π"],
    ["2^-3", "1/8"],
    ["6/2", null],
    ["ln2", null],
    ["sin20", null],
  ])("%s is %s", (sum, answer) => expect(exact(sum)).toBe(answer));

  it("knows the special angles in radians, and gives them back", () => {
    expect(exact("sin(π/3)", "rad")).toBe("√3/2");
    expect(exact("sin⁻¹0.5", "rad")).toBe("π/6");
    expect(exact("tan⁻¹1", "rad")).toBe("π/4");
    expect(says("cos⁻¹(√3/2)")).toBe("30");
    expect(says("sin⁻¹(-1/2)")).toBe("−30");
    expect(says("sin⁻¹1")).toBe("90");
    expect(says("cos⁻¹0")).toBe("90");
    expect(says("tan⁻¹0")).toBe("0");
    expect(says("sin⁻¹0.6")).toBe("36.86989765");
    expect(says("sin⁻¹0.5001")).not.toBe("30");
  });

  it("agrees with ordinary arithmetic at every whole degree", () => {
    for (let d = -360; d <= 720; d += 1) {
      const r = (d * Math.PI) / 180;
      expect(get(`sin(${d})`).answer!.value.n).toBeCloseTo(Math.sin(r), 12);
      expect(get(`cos(${d})`).answer!.value.n).toBeCloseTo(Math.cos(r), 12);
      if ((((d - 90) % 180) + 180) % 180 !== 0) expect(get(`tan(${d})`).answer!.value.n / (Math.tan(r) || 1)).toBeCloseTo(Math.abs(Math.tan(r)) < 1e-12 ? 0 : 1, 10);
    }
  });

  it("turns 7/4 into a mixed number and an angle into minutes", () => {
    expect(mixedNumber(get("7/4").answer!.value.x)).toEqual({ whole: "1", top: "3", bottom: "4" });
    expect(mixedNumber(get("3/4").answer!.value.x)).toBeNull();
    expect(degreesMinutes(get("sin⁻¹0.6").answer!.value.n)).toBe("36° 52′ 12″");
    expect(get("sin⁻¹0.6").answer!.angle).toBe(true);
    expect(get("sin⁻¹0.6+1").answer!.angle).toBe(false);
    expect(get("sin⁻¹0.6", "rad").answer!.angle).toBe(false);
  });
});

describe("rounding", () => {
  it.each<[string, Rounding, string]>([
    ["1.005", "2dp", "1.01"],
    ["2.675", "2dp", "2.68"],
    ["0.96", "1dp", "1.0"],
    ["9.96", "1dp", "10.0"],
    ["99.95", "1dp", "100.0"],
    ["0.04", "1dp", "0.0"],
    ["0.05", "1dp", "0.1"],
    ["5", "2dp", "5.00"],
    ["1234567", "3sf", "1,230,000"],
    ["0.0012345", "3sf", "0.00123"],
    ["0.5", "3sf", "0.500"],
    ["999.6", "3sf", "1,000"],
    ["-2.345", "2dp", "−2.35"],
    ["12345", "sci", "1.2345e4"],
    ["0.00056", "sci", "5.6e-4"],
    ["√2", "4sf", "1.414"],
    ["2/3", "full", "0.6666666667"],
    ["1/8", "full", "0.125"],
    ["123456789012", "full", "123,456,789,012"],
    ["1000000", "full", "1,000,000"],
    ["100*1.5", "full", "150"],
    ["0", "2dp", "0.00"],
  ])("%s to %s is %s", (sum, rounding, answer) => expect(says(sum, "deg", rounding)).toBe(answer));
});

describe("what it says when a sum has no answer", () => {
  it.each([
    ["5/0", "You can't divide by 0."],
    ["tan90", "tan has no value at 90°, 270° and so on."],
    ["√-4", "A negative number has no real square root."],
    ["sin⁻¹2", "sin⁻¹ needs a number from −1 to 1."],
    ["log0", "log needs a number greater than 0."],
    ["3!!!!", "That number is too big to show."],
    ["2.5!", "Factorial (!) needs a whole number, 0 or more."],
    ["1.2.3", "A number can have only one decimal point."],
    ["3)", "There is a closing bracket with no opening one."],
    ["3*/4", "Something is missing between × and ÷."],
    ["()", "There is nothing in the brackets."],
    ["10^999", "That number is too big to show."],
  ])("%s: %s", (sum, message) => expect(says(sum)).toBe(message));

  it("knows a sum still being typed from a wrong one", () => {
    for (const sum of ["", "3+", "sin", "2^", "√", "(", "5E", "4E-"]) expect(get(sum).error?.unfinished).toBe(true);
    for (const sum of ["3)", "5/0", "3+*2"]) expect(get(sum).error?.unfinished).toBe(false);
  });
});

describe("hints", () => {
  const hints = (sum: string, mode: AngleMode = "deg") => get(sum, mode).answer?.hints;
  it("spots the wrong angle setting", () => {
    expect(hints("sin30", "rad")).toEqual(["looks-like-degrees"]);
    expect(hints("sin(π/6)", "rad")).toEqual([]);
    expect(hints("sin2", "rad")).toEqual([]);
    expect(hints("cos(π/3)", "deg")).toEqual(["looks-like-radians"]);
    expect(hints("cos60")).toEqual([]);
  });
  it("points out a percentage added on its own, and a function that stopped before ×", () => {
    expect(hints("200+10%")).toEqual(["percent-of"]);
    expect(hints("200*10%")).toEqual([]);
    expect(hints("sin2*30")).toEqual(["function-stops-early"]);
    expect(hints("sin(2)*30")).toEqual([]);
  });
});
