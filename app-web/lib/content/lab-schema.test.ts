import path from "node:path";
import { describe, expect, it } from "vitest";
import { LAB_ENGINES, labSchema, toPublicLab, type Lab, type MeasurementLab } from "./lab-schema";
import { labIssues } from "./lab-validate";
import { loadLabs } from "./labs-load";
import { labMatchesQuestion } from "./labs";

const loaded = loadLabs(path.join(process.cwd(), "content"));
const pendulum = loaded.labs.find((l) => l.id === "sec.physics.lab.simple-pendulum") as MeasurementLab;
const circuit = loaded.labs.find((l) => l.id === "sec.physics.lab.ohms-law") as MeasurementLab;
const subjectOf = (id: string) => ["sec.physics", "sec.chemistry", "sec.biology"].find((s) => id.startsWith(`${s}.`)) ?? null;

describe("lab content", () => {
  it("loads every experiment with no errors, covering every engine", () => {
    expect(loaded.errors).toEqual([]);
    expect([...new Set(loaded.labs.map((l) => l.setup.engine))].sort()).toEqual([...LAB_ENGINES].sort());
  });

  it("strips the answer key before an experiment reaches the browser", () => {
    const text = JSON.stringify(toPublicLab(pendulum));
    expect(text).not.toContain("correctOptionId");
    expect(text).not.toContain("tolerance");
    expect(text).not.toContain("modelAnswer");
    expect(text).not.toContain(pendulum.prediction.explanation.slice(0, 30));
    expect(text).not.toContain("guide");
    expect(toPublicLab(pendulum).conclusion.find((c) => c.id === "c2")).toEqual({ id: "c2", kind: "short", prompt: pendulum.conclusion[1].prompt, points: 4 });
  });

  it("refuses a bad id, a correct option that is not an option, and missing row labels", () => {
    expect(labSchema.safeParse({ ...pendulum, id: "sec.physics.simple-pendulum" }).success).toBe(false);
    expect(labSchema.safeParse({ ...pendulum, id: "sec.chemistry.lab.simple-pendulum" }).success).toBe(false);
    expect(labSchema.safeParse({ ...pendulum, prediction: { ...pendulum.prediction, correctOptionId: "d", options: pendulum.prediction.options.slice(0, 3) } }).success).toBe(false);
    expect(labSchema.safeParse({ ...pendulum, table: { ...pendulum.table, rows: { min: 3, max: 4, labels: ["Rough"] } } }).success).toBe(false);
    expect(labSchema.safeParse({ ...pendulum, setup: { ...pendulum.setup, engine: "projectile" } }).success).toBe(false);
  });
});

describe("validateLabs", () => {
  it("passes the real experiments", () => {
    for (const lab of loaded.labs) expect(labIssues(lab, subjectOf, true), lab.id).toEqual([]);
  });

  it("catches column and analysis names the engine does not have, and a graph it cannot draw", () => {
    const broken: MeasurementLab = {
      ...pendulum,
      table: { ...pendulum.table, columns: [...pendulum.table.columns.slice(1), { id: "mass", label: "$m$", unit: "kg", decimals: 2 }] },
      analysis: [{ ...pendulum.analysis[0], id: "speed" }],
      graph: { x: "time", y: "length", title: "nope" },
    };
    const issues = labIssues(broken, subjectOf, true).join("\n");
    expect(issues).toMatch(/no column "mass"/);
    expect(issues).toMatch(/column "length" is missing/);
    expect(issues).toMatch(/cannot check "speed"/);
    expect(issues).toMatch(/must ask for "gravity"/);
    expect(issues).toMatch(/cannot plot length against time/);
  });

  it("catches unknown subtopics, maths that does not render, and a meter that goes off scale", () => {
    const broken: Lab = {
      ...circuit,
      subtopicIds: ["sec.physics.nowhere.nothing", "sec.chemistry.stoichiometry.mole-concept"],
      objective: "Find $\\frac{V}{I$.",
      setup: { ...circuit.setup, engine: "dc-circuit", resistorChoices: [1] } as MeasurementLab["setup"],
    };
    const issues = labIssues(broken, (id) => (id.includes("nowhere") ? null : subjectOf(id)), true).join("\n");
    expect(issues).toMatch(/Unknown subtopic sec.physics.nowhere.nothing/);
    expect(issues).toMatch(/not in sec.physics/);
    expect(issues).toMatch(/objective: maths does not render/);
    expect(issues).toMatch(/off the ammeter's scale/);
  });
});

describe("Try this experiment", () => {
  const question = (stem: string, board: "WAEC" | "JAMB" | "internal" = "WAEC", subtopicId = pendulum.subtopicIds[0]) => ({
    stem,
    subtopicId,
    examMeta: { board, style: "exam-pattern" as const },
  });

  it("links an exam-board question about the apparatus in a linked subtopic", () => {
    expect(labMatchesQuestion(pendulum, question("In a simple pendulum experiment, the student timed 20 oscillations."))).toBe(true);
    expect(labMatchesQuestion(pendulum, question("Pendulums swing."))).toBe(true);
    expect(labMatchesQuestion(pendulum, question("A pendulum swings.", "JAMB"))).toBe(true);
  });

  it("does not link other boards, other subtopics, or words inside other words", () => {
    expect(labMatchesQuestion(pendulum, question("A pendulum swings.", "internal"))).toBe(false);
    expect(labMatchesQuestion(pendulum, question("A pendulum swings.", "WAEC", "sec.physics.motion.motion-graphs"))).toBe(false);
    expect(labMatchesQuestion({ ...pendulum, practiceMatch: ["titre"] }, question("A subtitre appears."))).toBe(false);
  });
});
