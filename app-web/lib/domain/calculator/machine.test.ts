import { describe, expect, it } from "vitest";
import { calculatorHelps } from "./calculator-helps";
import { show } from "./format";
import { GRAPH_KEYS, inWords, SCIENTIFIC_KEYS, spell, STANDARD_KEYS } from "./keys";
import { press, START, type Action, type Calculator } from "./machine";
import type { Token } from "./types";

const t = (...tokens: Token[]): Action => ({ do: "type", tokens });
const eq: Action = { do: "equals" };
const run = (...actions: Action[]) => actions.reduce<Calculator>(press, START);
const line = (s: Calculator) => s.tokens.map((x) => (typeof x === "string" ? x : x.label)).join(" ");
const answer = (s: Calculator) => show(s.history[s.history.length - 1].value).text;

describe("pressing keys", () => {
  it("starts a new sum after =, or carries on from the answer", () => {
    const five = run(t("2"), t("+"), t("3"), eq);
    expect(answer(five)).toBe("5");
    expect(line(press(five, t("7")))).toBe("7");
    expect(line(press(five, t("sin")))).toBe("sin");
    expect(line(press(five, t("×")))).toBe("Ans ×");
    expect(answer([t("²"), eq].reduce<Calculator>(press, five))).toBe("25");
  });
  it("keeps an answer's full value, whatever it was rounded to", () => {
    const s = [{ do: "round", rounding: "1dp" }, t("1"), t("÷"), t("3"), eq, t("×"), t("3"), eq] as Action[];
    expect(answer(run(...s))).toBe("1");
  });
  it("lets an old answer stay what it was when a newer one arrives", () => {
    const s = run(t("4"), eq, { do: "answer" }, t("+"), t("1"), eq);
    const again = press(s, { do: "edit", line: s.history[1] });
    expect(answer(press(again, eq))).toBe("5");
  });
  it("swaps one sign for another, but allows × then −", () => {
    expect(line(run(t("5"), t("+"), t("×")))).toBe("5 ×");
    expect(line(run(t("5"), t("×"), t("−")))).toBe("5 × −");
    expect(line(run(t("5"), t("×"), t("−"), t("+")))).toBe("5 +");
  });
  it("puts a × where two numbers would run together", () => {
    expect(line(run(t("5"), t("ten", "^")))).toBe("5 × ten ^");
    expect(line(run(t("5"), eq, { do: "answer" }, t("2")))).toBe("Ans × 2");
  });
  it("types and deletes where the cursor is", () => {
    const s = run(t("1"), t("3"), { do: "move", to: 1 }, t("2"));
    expect(line(s)).toBe("1 2 3");
    expect(line(press(s, { do: "back" }))).toBe("1 3");
  });
  it("says what is wrong and keeps the sum", () => {
    const s = run(t("5"), t("÷"), t("0"), eq);
    expect(s.message).toBe("You can't divide by 0.");
    expect(line(s)).toBe("5 ÷ 0");
    expect(s.history).toEqual([]);
    expect(press(s, { do: "back" }).message).toBeNull();
  });
  it("stops at a length nobody types on purpose", () => {
    let s = START;
    for (let i = 0; i < 200; i += 1) s = press(s, t("1"));
    expect(s.tokens).toHaveLength(120);
  });
});

describe("± and the memory", () => {
  const flip: Action = { do: "negate" };
  it("turns the last number into its negative, and back", () => {
    expect(line(run(t("5"), t("+"), t("1"), t("2"), flip))).toBe("5 + − 1 2");
    expect(line(run(t("5"), t("+"), t("1"), t("2"), flip, flip))).toBe("5 + 1 2");
    expect(line(run(t("("), t("1"), t("+"), t("2"), t(")"), flip))).toBe("− ( 1 + 2 )");
    expect(answer(run(t("5"), t("−"), t("3"), flip, eq))).toBe("8");
    expect(answer(run(t("9"), eq, flip, eq))).toBe("−9");
  });
  it("keeps, adds, takes away and brings back", () => {
    const s = run(t("6"), { do: "memory", key: "MS" }, { do: "clear" }, t("4"), { do: "memory", key: "M+" }, { do: "clear" }, t("1"), { do: "memory", key: "M−" }, { do: "clear" }, t("2"), { do: "memory", key: "MR" }, eq);
    expect(answer(s)).toBe("18");
    expect(run(t("6"), { do: "memory", key: "MS" }, { do: "memory", key: "MC" }).memory).toBeNull();
    expect(run(t("6"), t("+"), { do: "memory", key: "MS" }).message).toMatch(/Work out a sum first/);
  });
});

describe("the pad", () => {
  it("fills every row in each mode, each key with its own name", () => {
    expect([STANDARD_KEYS.length % 4, SCIENTIFIC_KEYS.length % 5, GRAPH_KEYS.length % 5]).toEqual([0, 0, 0]);
    for (const keys of [STANDARD_KEYS, SCIENTIFIC_KEYS, GRAPH_KEYS]) {
      const names = keys.flatMap((k) => [k.name, ...(k.second ? [k.second.name] : [])]);
      expect(new Set(names).size).toBe(names.length);
    }
  });
  it("reads a sum out in words", () => {
    expect(inWords(["sin", "3", "0", "+", "√", "1", "2", ".", "5"])).toBe("sine 30 plus the square root of 12.5");
  });
  it("takes names spelled out on a keyboard", () => {
    const type = (text: string) => {
      let word = "";
      const out: Token[] = [];
      for (const c of text) {
        const r = spell(word, c);
        word = r.word;
        if (r.types) out.push(...r.types);
      }
      return out;
    };
    expect(type("sin")).toEqual(["sin"]);
    expect(type("asin")).toEqual(["sin⁻¹"]);
    expect(type("qqpi")).toEqual(["π"]);
    expect(type("sqrtlncos")).toEqual(["√", "ln", "cos"]);
  });
});

describe("which questions get a calculator", () => {
  it.each([
    ["In triangle ABC, $\\angle B = 90°$. If $\\sin A = 0.6$, find $\\cos A$.", []],
    ["A car travels 60 km in 2 hours. What is its speed?", []],
    ["What is the resistance?", ["2 Ω", "4 Ω", "6 Ω", "8 Ω"]],
    ["Find 20% of ₦400.", []],
  ])("%s: yes", (stem, options) => expect(calculatorHelps({ stem, options: options.map((text) => ({ text })) })).toBe(true));
  it.each([
    ["Retailers buy goods in bulk from producers.", ["True", "False"]],
    ["Which of these is a noun?", ["run", "table", "quickly", "blue"]],
    ["When did Nigeria become a republic?", ["1960", "1963", "1966", "1979"]],
    ["Which gas turns lime water milky?", ["CO₂", "O₂", "H₂", "N₂"]],
  ])("%s: no", (stem, options) => expect(calculatorHelps({ stem, options: options.map((text) => ({ text })) })).toBe(false));
});
