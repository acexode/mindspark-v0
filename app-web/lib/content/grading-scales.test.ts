// @vitest-environment node
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildGradingScales } from "./grading-scales";

describe("grading scales (content)", () => {
  it("loads the three shipped scales cleanly, in order, all awaiting a handbook check", () => {
    const { scales, errors } = buildGradingScales();
    expect(errors).toEqual([]);
    expect(scales.map((s) => s.id)).toEqual(["nigerian-university-5-point", "university-4-point", "polytechnic-4-point"]);
    expect(scales.every((s) => s.checked === false)).toBe(true);
    expect(scales[0].classes[0]).toEqual({ name: "First Class", min: 4.5 });
  });

  it("reports a broken file instead of loading it", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "scales-"));
    const good = { id: "x-scale", order: 0, name: "X scale", shortName: "X", institutionType: "university", maxPoint: 5, checked: false, classes: [{ name: "First", min: 4.5 }] };
    writeFileSync(path.join(dir, "x-scale.json"), JSON.stringify({ ...good, grades: [{ grade: "A", min: 70, point: 5 }, { grade: "F", min: 10, point: 0 }] }));
    writeFileSync(path.join(dir, "wrong-name.json"), JSON.stringify({ ...good, id: "y-scale", grades: [{ grade: "A", min: 70, point: 5 }, { grade: "F", min: 0, point: 0 }] }));
    writeFileSync(path.join(dir, "bad.json"), "{");
    const { scales, errors } = buildGradingScales(dir);
    expect(errors.map((e) => e.file).sort()).toEqual(["grading-scales/bad.json", "grading-scales/wrong-name.json", "grading-scales/x-scale.json"]);
    expect(errors.find((e) => e.file.endsWith("x-scale.json"))?.message).toContain("must start at 0");
    expect(scales.map((s) => s.id)).toEqual(["y-scale"]);
  });
});
