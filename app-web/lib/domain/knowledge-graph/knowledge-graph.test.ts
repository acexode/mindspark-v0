import { describe, expect, it } from "vitest";
import { findCycles } from "@/lib/content/prerequisite-validate";
import type { ContentIndex } from "@/lib/content/loader";
import { buildGraph, taughtByClass } from "./graph";
import { rootCauses, strongestRootCause, suggestionHeadline } from "./root-causes";
import { mastery, sub, subject } from "./fixtures.test-helpers";

const maths = subject("sec.maths", [
  { slug: "algebra", subtopics: [sub("sec.maths.algebra.basics", 1), sub("sec.maths.algebra.simplify", 2, ["sec.maths.algebra.basics"])] },
  {
    slug: "calculus",
    classLevels: ["SS2"],
    subtopics: [
      sub("sec.maths.calculus.limits", 1, ["sec.maths.algebra.simplify"]),
      sub("sec.maths.calculus.differentiation", 2, ["sec.maths.calculus.limits", "sec.maths.algebra.simplify"]),
    ],
  },
  { slug: "graphs", subtopics: [sub("sec.maths.graphs.gradient", 1, [], ["SS2", "SS3"])] },
]);
const physics = subject("sec.physics", [
  { slug: "motion", subtopics: [sub("sec.physics.motion.graphs", 1, ["sec.maths.graphs.gradient", "sec.maths.algebra.basics"])] },
]);
const course = subject(
  "ug.cs",
  [
    { slug: "intro", subtopics: [sub("ug.cs.intro.a", 1), sub("ug.cs.intro.b", 2)] },
    { slug: "next", subtopics: [sub("ug.cs.next.c", 1), sub("ug.cs.next.d", 2)] },
  ],
  "undergraduate",
);

const graph = buildGraph([maths, physics, course], "secondary");
const ugGraph = buildGraph([maths, physics, course], "undergraduate");
const none = { mastery: {}, seen: new Set<string>() };

describe("buildGraph", () => {
  it("keeps one level and adds edges across subjects", () => {
    expect(graph.nodes.has("ug.cs.intro.a")).toBe(false);
    expect(graph.parents.get("sec.physics.motion.graphs")!.map((e) => e.from)).toEqual([
      "sec.maths.graphs.gradient",
      "sec.maths.algebra.basics",
    ]);
    expect(graph.children.get("sec.maths.algebra.basics")!.map((e) => e.to)).toContain("sec.physics.motion.graphs");
  });

  it("infers course-order edges only for a university course with none listed, and marks them", () => {
    expect(ugGraph.courseOrderSubjects.has("ug.cs")).toBe(true);
    expect(ugGraph.parents.get("ug.cs.intro.b")).toEqual([{ from: "ug.cs.intro.a", to: "ug.cs.intro.b", kind: "course-order" }]);
    // A topic's first unit comes after the previous topic's last.
    expect(ugGraph.parents.get("ug.cs.next.c")!.map((e) => e.from)).toEqual(["ug.cs.intro.b"]);
    expect(ugGraph.parents.get("ug.cs.intro.a")).toEqual([]);
    expect(graph.courseOrderSubjects.size).toBe(0);
  });

  it("uses a university course's own prerequisites once it lists any, and infers nothing for its starting points", () => {
    const ordered = subject(
      "ug.dsa",
      [
        { slug: "lists", subtopics: [sub("ug.dsa.lists.arrays", 1, ["ug.cs.intro.b"]), sub("ug.dsa.lists.linked", 2)] },
        { slug: "trees", subtopics: [sub("ug.dsa.trees.binary", 1, ["ug.dsa.lists.linked"])] },
      ],
      "undergraduate",
    );
    const g = buildGraph([course, ordered], "undergraduate");
    expect(g.courseOrderSubjects).toEqual(new Set(["ug.cs"]));
    expect(g.parents.get("ug.dsa.lists.arrays")).toEqual([{ from: "ug.cs.intro.b", to: "ug.dsa.lists.arrays", kind: "listed" }]);
    expect(g.parents.get("ug.dsa.lists.linked")).toEqual([]);
    expect(g.parents.get("ug.dsa.trees.binary")!.map((e) => e.kind)).toEqual(["listed"]);
    // The reason names the course it goes back to.
    const m = mastery({ "ug.dsa.lists.arrays": [20, 4], "ug.cs.intro.b": [30, 5] });
    const [cause] = rootCauses(g, { mastery: m, seen: new Set() }, "ug.dsa.lists.arrays");
    expect(cause.courseOrder).toBe(false);
    expect(cause.reason).toBe("Arrays builds on B (Cs), and your mastery there is 30% after 5 answers.");
  });

  it("drops prerequisites on other levels or unknown ids", () => {
    const odd = subject("sec.odd", [{ slug: "t", subtopics: [sub("sec.odd.t.a", 1, ["ug.cs.intro.a", "sec.nope.t.x"])] }]);
    const g = buildGraph([odd, course], "secondary");
    expect(g.parents.get("sec.odd.t.a")).toEqual([]);
  });

  it("cycles are rejected by content:validate's check", () => {
    const loop = subject("sec.loop", [{ slug: "t", subtopics: [sub("sec.loop.t.a", 1, ["sec.loop.t.b"]), sub("sec.loop.t.b", 2, ["sec.loop.t.a"])] }]);
    const subtopicById: ContentIndex["subtopicById"] = new Map();
    for (const topic of loop.topics) for (const s of topic.subtopics) subtopicById.set(s.id, { subtopic: s, topic, subject: loop });
    expect(findCycles({ subtopicById })).toHaveLength(1);
  });
});

describe("rootCauses", () => {
  it("ranks a much weaker ancestor further back above a less weak direct prerequisite", () => {
    const m = mastery({
      "sec.maths.calculus.differentiation": [20, 6],
      "sec.maths.calculus.limits": [30, 6],
      "sec.maths.algebra.simplify": [45, 6],
      "sec.maths.algebra.basics": [10, 6],
    });
    const causes = rootCauses(graph, { mastery: m, seen: new Set() }, "sec.maths.calculus.differentiation");
    expect(causes.map((c) => c.subtopicId)).toEqual(["sec.maths.algebra.basics", "sec.maths.calculus.limits"]);
    expect(causes[0].depth).toBe(2);
    expect(causes[0].via).toEqual(["sec.maths.algebra.simplify"]);
    expect(causes[1].reason).toBe("Differentiation builds on Limits, and your mastery there is 30% after 6 answers.");
    expect(causes[0].reason).toBe(
      "Differentiation builds on Simplify, which builds on Basics. Your mastery in Basics is 10% after 6 answers.",
    );
  });

  it("ranks the nearer ancestor first at the same score and evidence", () => {
    const m = mastery({ "sec.maths.calculus.limits": [30, 6], "sec.maths.algebra.basics": [30, 6] });
    const causes = rootCauses(graph, { mastery: m, seen: new Set() }, "sec.maths.calculus.differentiation");
    expect(causes.map((c) => c.subtopicId)).toEqual(["sec.maths.calculus.limits", "sec.maths.algebra.basics"]);
  });

  it("ignores proficient ancestors, and untested ones the student has already seen", () => {
    const m = mastery({ "sec.maths.calculus.limits": [80, 6] });
    const seen = new Set(["sec.maths.algebra.simplify"]);
    const causes = rootCauses(graph, { mastery: m, seen }, "sec.maths.calculus.differentiation");
    expect(causes.map((c) => [c.subtopicId, c.kind])).toEqual([["sec.maths.algebra.basics", "untested"]]);
    expect(causes[0].reason).toContain("You have not tried Basics yet.");
  });

  it("still suggests a lesson the placement check passed over, says so, and never ahead of one with answers behind it", () => {
    // Basics is only just weak and two steps back; Simplify, one step back, was placed past.
    const m = mastery({ "sec.maths.algebra.basics": [64, 2] });
    const input = { mastery: m, seen: new Set(["sec.maths.calculus.limits"]), placedPast: new Set(["sec.maths.algebra.simplify"]) };
    const causes = rootCauses(graph, input, "sec.maths.calculus.differentiation");
    expect(causes.map((c) => [c.subtopicId, c.kind, c.placedPast])).toEqual([
      ["sec.maths.algebra.basics", "weak", false],
      ["sec.maths.algebra.simplify", "untested", true],
    ]);
    expect(causes[1]!.reason).toBe("Differentiation builds on Simplify, and your placement check skipped it, so you have not answered anything on it here.");
    expect(causes[1]!.strong).toBe(false);
    expect(suggestionHeadline(causes[1]!, "Differentiation", "Simplify")).toBe("Before Differentiation, make sure of Simplify. Your placement check skipped it.");
  });

  it("lets the student's own answers speak once there are some, placed past or not", () => {
    const m = mastery({ "sec.maths.algebra.simplify": [20, 4] });
    const [cause] = rootCauses(graph, { mastery: m, seen: new Set(), placedPast: new Set(["sec.maths.algebra.simplify"]) }, "sec.maths.calculus.differentiation");
    expect(cause).toMatchObject({ subtopicId: "sec.maths.algebra.simplify", kind: "weak", placedPast: false });
  });

  it("prefers more evidence at the same score", () => {
    const m = mastery({ "sec.maths.calculus.limits": [30, 1], "sec.maths.algebra.simplify": [30, 8] });
    const causes = rootCauses(graph, { mastery: m, seen: new Set() }, "sec.maths.calculus.differentiation");
    expect(causes[0].subtopicId).toBe("sec.maths.algebra.simplify");
  });

  it("stops three steps back and returns at most two", () => {
    expect(rootCauses(graph, none, "sec.maths.calculus.differentiation").length).toBeLessThanOrEqual(2);
    const chain = subject("sec.chain", [
      { slug: "t", subtopics: ["a", "b", "c", "d", "e"].map((s, i, all) => sub(`sec.chain.t.${s}`, i + 1, i ? [`sec.chain.t.${all[i - 1]}`] : [])) },
    ]);
    const g = buildGraph([chain], "secondary");
    const m = mastery({ "sec.chain.t.a": [0, 9], "sec.chain.t.b": [90, 9], "sec.chain.t.c": [90, 9], "sec.chain.t.d": [90, 9] });
    expect(rootCauses(g, { mastery: m, seen: new Set() }, "sec.chain.t.e")).toEqual([]);
  });

  it("names the other subject in a cross-subject reason", () => {
    const m = mastery({ "sec.maths.algebra.basics": [25, 5] });
    const [cause] = rootCauses(graph, { mastery: m, seen: new Set(), studentClass: "SS2" }, "sec.physics.motion.graphs");
    expect(cause.reason).toBe("Graphs builds on Basics (Maths), and your mastery there is 25% after 5 answers.");
  });

  it("never suggests something the student's class has not been taught yet", () => {
    const gradient = graph.nodes.get("sec.maths.graphs.gradient")!;
    expect(taughtByClass(gradient, "SS1")).toBe(false);
    expect(taughtByClass(gradient, "SS2")).toBe(true);
    const ss1 = rootCauses(graph, { ...none, studentClass: "SS1" }, "sec.physics.motion.graphs").map((c) => c.subtopicId);
    expect(ss1).toEqual(["sec.maths.algebra.basics"]);
    const ss2 = rootCauses(graph, { ...none, studentClass: "SS2" }, "sec.physics.motion.graphs").map((c) => c.subtopicId);
    expect(ss2).toContain("sec.maths.graphs.gradient");
    // A whole topic taught later (Calculus is SS2) is not suggested either.
    const m = mastery({ "sec.maths.calculus.limits": [10, 9] });
    expect(rootCauses(graph, { mastery: m, seen: new Set(), studentClass: "SS1" }, "sec.maths.calculus.differentiation").map((c) => c.subtopicId)).not.toContain(
      "sec.maths.calculus.limits",
    );
  });

  it("speaks of course order for inferred edges", () => {
    const m = mastery({ "ug.cs.intro.b": [20, 4] });
    const [cause] = rootCauses(ugGraph, { mastery: m, seen: new Set() }, "ug.cs.next.d");
    expect(cause.courseOrder).toBe(true);
    expect(cause.reason).toBe("B comes 2 units before D in course order, and your mastery there is 20% after 4 answers.");
  });
});

describe("strongestRootCause", () => {
  it("needs a stuck subtopic and a weak ancestor on real evidence", () => {
    const weakOnly = mastery({ "sec.maths.calculus.differentiation": [20, 5], "sec.maths.calculus.limits": [30, 2] });
    expect(strongestRootCause(graph, { mastery: weakOnly, seen: new Set() }, ["sec.maths.calculus.differentiation"])).toBeNull();
    const strong = mastery({ "sec.maths.calculus.differentiation": [20, 5], "sec.maths.calculus.limits": [30, 5] });
    expect(strongestRootCause(graph, { mastery: strong, seen: new Set() }, ["sec.maths.calculus.differentiation"])?.subtopicId).toBe(
      "sec.maths.calculus.limits",
    );
    const notStuck = mastery({ "sec.maths.calculus.differentiation": [70, 5], "sec.maths.calculus.limits": [30, 5] });
    expect(strongestRootCause(graph, { mastery: notStuck, seen: new Set() }, ["sec.maths.calculus.differentiation"])).toBeNull();
  });
});

describe("suggestionHeadline", () => {
  it("asks for fifteen minutes on a weak ancestor and a first look at an untested one", () => {
    expect(suggestionHeadline({ kind: "weak" }, "Differentiation", "Limits")).toBe("Before Differentiation, spend 15 minutes on Limits.");
    expect(suggestionHeadline({ kind: "untested" }, "Differentiation", "Limits")).toBe("Before Differentiation, try Limits. You have not opened it yet.");
  });
});

describe("taughtByClass", () => {
  it("counts JSS content as already taught to an SS student, and SS content as later for JSS", () => {
    const jss = subject("sec.jss", [{ slug: "t", classLevels: ["JSS1"], subtopics: [sub("sec.jss.t.a", 1)] }]);
    const g = buildGraph([jss, maths], "secondary");
    expect(taughtByClass(g.nodes.get("sec.jss.t.a")!, "SS1")).toBe(true);
    expect(taughtByClass(g.nodes.get("sec.maths.algebra.basics")!, "JSS3")).toBe(false);
    expect(taughtByClass(g.nodes.get("sec.maths.algebra.basics")!, "SS1")).toBe(true);
  });
});
