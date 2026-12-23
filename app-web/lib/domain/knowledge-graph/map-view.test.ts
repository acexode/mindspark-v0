import { describe, expect, it } from "vitest";
import { buildGraph } from "./graph";
import { layout, MAX_ROWS, NODE_H, NODE_W } from "./layout";
import { buildListView } from "./list-view";
import { buildMapView, CLUSTER_ABOVE, type MapScope } from "./map-view";
import { mastery, sub, subject } from "./fixtures.test-helpers";

const maths = subject("sec.maths", [
  { slug: "algebra", subtopics: [sub("sec.maths.algebra.basics", 1), sub("sec.maths.algebra.simplify", 2, ["sec.maths.algebra.basics"])] },
  { slug: "graphs", classLevels: ["SS2"], subtopics: [sub("sec.maths.graphs.gradient", 1, ["sec.maths.algebra.simplify"])] },
]);
const physics = subject("sec.physics", [
  {
    slug: "motion",
    subtopics: [
      sub("sec.physics.motion.speed", 1),
      sub("sec.physics.motion.graphs", 2, ["sec.physics.motion.speed", "sec.maths.graphs.gradient"]),
      sub("sec.physics.motion.equations", 3, ["sec.physics.motion.speed"]),
    ],
  },
  { slug: "forces", subtopics: [sub("sec.physics.forces.newton", 1, ["sec.physics.motion.equations"])] },
]);
const graph = buildGraph([maths, physics], "secondary");

function scopeOf(s: typeof physics, extra: Partial<MapScope> = {}): MapScope {
  return {
    subjectId: s.id,
    topics: s.topics.map((t) => ({ id: t.id, name: t.name, subtopicIds: t.subtopics.map((x) => x.id) })),
    mastery: {},
    ...extra,
  };
}

describe("lessons before the student's starting point", () => {
  const placedPast = new Set(["sec.physics.motion.speed", "sec.maths.graphs.gradient"]);
  const scope = scopeOf(physics, { placedPast });

  it("are placed past on the map, own and from elsewhere, and never a mastery state", () => {
    const nodes = new Map(buildMapView(graph, scope).nodes.map((n) => [n.id, n]));
    expect(nodes.get("sec.physics.motion.speed")).toMatchObject({ placedPast: true, state: "not_started", score: 0 });
    expect(nodes.get("sec.maths.graphs.gradient")?.placedPast).toBe(true);
    expect(nodes.get("sec.physics.motion.graphs")?.placedPast).toBe(false);
  });

  it("have their own mark on the mini-map and add nothing to the topic's score", () => {
    const [motion] = buildMapView(graph, scope).clusters;
    expect(motion).toMatchObject({ states: ["placed", "not_started", "not_started"], score: 0 });
  });

  it("read as placed past in the list", () => {
    const [motion] = buildListView(graph, scope);
    expect(motion!.items[0]).toMatchObject({ placedPast: true, started: false, text: "Speed, placed past" });
  });

  it("do not hold the map on a topic with nothing else left", () => {
    const many = subject("sec.big", [
      { slug: "one", subtopics: [sub("sec.big.one.a", 1)] },
      { slug: "two", subtopics: Array.from({ length: CLUSTER_ABOVE }, (_, i) => sub(`sec.big.two.s${i}`, i + 1)) },
    ]);
    const big = buildGraph([many], "secondary");
    expect(buildMapView(big, scopeOf(many)).focusTopicId).toBe("sec.big.one");
    expect(buildMapView(big, scopeOf(many, { placedPast: new Set(["sec.big.one.a"]) })).focusTopicId).toBe("sec.big.two");
  });
});

describe("layout", () => {
  const input = {
    lanes: [
      { id: "a", label: "A" },
      { id: "b", label: "B" },
    ],
    nodes: [
      { id: "n1", lane: "a", order: 1 },
      { id: "n2", lane: "a", order: 2 },
      { id: "n3", lane: "a", order: 3 },
      { id: "n4", lane: "b", order: 4 },
    ],
    edges: [
      { from: "n1", to: "n2" },
      { from: "n1", to: "n3" },
      { from: "n3", to: "n4" },
    ],
  };

  it("is deterministic, whatever order the input comes in", () => {
    const shuffled = { ...input, nodes: [...input.nodes].reverse(), edges: [...input.edges].reverse() };
    const a = layout(input);
    const b = layout(shuffled);
    expect([...b.nodes].sort((x, y) => x.id.localeCompare(y.id))).toEqual([...a.nodes].sort((x, y) => x.id.localeCompare(y.id)));
    expect(b.edges).toEqual(a.edges);
    expect(layout(input)).toEqual(a);
  });

  it("puts a prerequisite to the left in its lane, and lanes top to bottom", () => {
    const placed = new Map(layout(input).nodes.map((n) => [n.id, n]));
    expect(placed.get("n2")!.x).toBeGreaterThan(placed.get("n1")!.x);
    expect(placed.get("n2")!.x).toBe(placed.get("n3")!.x);
    expect(placed.get("n3")!.y).toBeGreaterThan(placed.get("n2")!.y);
    expect(placed.get("n4")!.y).toBeGreaterThan(placed.get("n3")!.y + NODE_H);
  });

  it("never overlaps two nodes, and spills a crowded column", () => {
    const many = {
      lanes: [{ id: "a", label: "A" }],
      nodes: Array.from({ length: 7 }, (_, i) => ({ id: `n${i}`, lane: "a", order: i })),
      edges: [],
    };
    const { nodes, width } = layout(many);
    const columns = new Set(nodes.map((n) => n.x));
    expect(columns.size).toBe(Math.ceil(7 / MAX_ROWS));
    for (const a of nodes) {
      for (const b of nodes) {
        if (a === b) continue;
        expect(Math.abs(a.x - b.x) >= NODE_W || Math.abs(a.y - b.y) >= NODE_H).toBe(true);
      }
      expect(a.x + NODE_W).toBeLessThanOrEqual(width);
    }
  });
});

describe("buildMapView", () => {
  it("shows a small subject whole, grouped by topic, with outside prerequisites in their own lane", () => {
    const view = buildMapView(graph, scopeOf(physics, { studentClass: "SS1" }));
    expect(view.mode).toBe("whole");
    expect(view.lanes.map((l) => l.label)).toEqual(["Comes first, from other subjects or classes", "Motion", "Forces"]);
    const gradient = view.nodes.find((n) => n.id === "sec.maths.graphs.gradient")!;
    expect(gradient.role).toBe("builds-on");
    // Drawn, but quietly marked: an SS1 student has not been taught it.
    expect(gradient.laterInSchool).toBe(true);
    expect(view.nodes.find((n) => n.id === "sec.physics.motion.graphs")!.needs).toEqual(["Speed", "Gradient (Maths)"]);
    expect(view.edges.map((e) => `${e.from}>${e.to}`)).toContain("sec.maths.graphs.gradient>sec.physics.motion.graphs");
  });

  it("shows one topic at a time above the threshold, with a cluster per topic for the mini-map", () => {
    const big = subject("sec.big", [
      { slug: "one", subtopics: Array.from({ length: CLUSTER_ABOVE }, (_, i) => sub(`sec.big.one.s${i}`, i)) },
      { slug: "two", subtopics: [sub("sec.big.two.a", 1, ["sec.big.one.s3"]), sub("sec.big.two.b", 2, ["sec.big.two.a"])] },
    ]);
    const g = buildGraph([big], "secondary");
    const view = buildMapView(g, { ...scopeOf(big), focusTopicId: "sec.big.two" });
    expect(view.mode).toBe("cluster");
    expect(view.focusTopicId).toBe("sec.big.two");
    expect(view.nodes.filter((n) => n.role === "own").map((n) => n.id)).toEqual(["sec.big.two.a", "sec.big.two.b"]);
    expect(view.nodes.filter((n) => n.role === "builds-on").map((n) => n.id)).toEqual(["sec.big.one.s3"]);
    expect(view.clusters.map((c) => c.states.length)).toEqual([CLUSTER_ABOVE, 2]);
    // With no topic asked for, the first one with work left.
    const done = Object.fromEntries(big.topics[0].subtopics.map((s) => [s.id, { subtopicId: s.id, score: 90, evidenceCount: 5, state: "mastered" as const, lastPractisedAt: null }]));
    expect(buildMapView(g, { ...scopeOf(big), mastery: done }).focusTopicId).toBe("sec.big.two");
  });

  it("speaks of courses at university, and leaves out what a shared course leads to in another programme", () => {
    const shared = subject("ug.maths", [{ slug: "calculus", subtopics: [sub("ug.maths.calculus.odes", 1, ["ug.basics.t.a"])] }], "undergraduate");
    const basics = subject("ug.basics", [{ slug: "t", subtopics: [sub("ug.basics.t.a", 1), sub("ug.basics.t.b", 2, ["ug.basics.t.a"])] }], "undergraduate");
    const civil = subject("ug.civil", [{ slug: "t", subtopics: [sub("ug.civil.t.soil", 1, ["ug.maths.calculus.odes"])] }], "undergraduate");
    const mech = subject("ug.mech", [{ slug: "t", subtopics: [sub("ug.mech.t.vibration", 1, ["ug.maths.calculus.odes"])] }], "undergraduate");
    const g = buildGraph([shared, basics, civil, mech], "undergraduate");
    const all = buildMapView(g, scopeOf(shared));
    expect(all.lanes[0].label).toBe("Comes first, from other courses");
    expect(all.nodes.find((n) => n.role === "own")!.leadsTo).toEqual(["Soil (Civil)", "Vibration (Mech)"]);
    const mine = buildMapView(g, scopeOf(shared, { courseIds: new Set(["ug.maths", "ug.basics", "ug.mech"]) }));
    expect(mine.nodes.find((n) => n.role === "own")!.leadsTo).toEqual(["Vibration (Mech)"]);
  });

  it("marks a node stuck from its mastery", () => {
    const view = buildMapView(graph, scopeOf(physics, { mastery: mastery({ "sec.physics.motion.speed": [20, 4] }) }));
    expect(view.nodes.find((n) => n.id === "sec.physics.motion.speed")!.stuck).toBe(true);
  });
});

describe("buildListView", () => {
  it("matches the graph: every subtopic once, with exactly its prerequisites", () => {
    const scope = scopeOf(physics, { studentClass: "SS1", mastery: mastery({ "sec.physics.motion.graphs": [38, 3] }) });
    const groups = buildListView(graph, scope);
    const items = groups.flatMap((g) => g.items);
    expect(items.map((i) => i.id).sort()).toEqual(physics.topics.flatMap((t) => t.subtopics.map((s) => s.id)).sort());
    for (const item of items) {
      expect(item.needs.map((n) => n.id).sort()).toEqual(graph.parents.get(item.id)!.map((e) => e.from).sort());
    }
    const line = items.find((i) => i.id === "sec.physics.motion.graphs")!;
    expect(line.text).toBe("Graphs, 38%, needs Speed and Gradient (Maths) (later in school)");
    expect(items.find((i) => i.id === "sec.physics.motion.speed")!.text).toBe("Speed, not started");
    // The map shows the same edges for its own nodes.
    const view = buildMapView(graph, scope);
    for (const node of view.nodes.filter((n) => n.role === "own")) {
      expect(view.edges.filter((e) => e.to === node.id).map((e) => e.from).sort()).toEqual(items.find((i) => i.id === node.id)!.needs.map((n) => n.id).sort());
    }
  });

  it("says course order for inferred university edges", () => {
    const course = subject("ug.cs", [{ slug: "intro", subtopics: [sub("ug.cs.intro.a", 1), sub("ug.cs.intro.b", 2)] }], "undergraduate");
    const g = buildGraph([course], "undergraduate");
    const [group] = buildListView(g, scopeOf(course));
    expect(group.items[1].text).toBe("B, not started, after A in course order");
  });
});
