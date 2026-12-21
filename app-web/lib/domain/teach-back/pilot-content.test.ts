import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { lessonSchema } from "@/lib/content/schema";
import { quickCheck } from "./quick-check";
import { applyErrors, coverage } from "./result";
import { buildSpec, lessonText } from "./spec";

/**
 * The six pilot lessons, checked against answers a student might really write: a good explanation should score
 * well with no errors flagged, a thin one should not, and the classic mistakes should be caught.
 */
const SUBJECTS = path.join(process.cwd(), "content", "subjects");
const TOPICS = path.join(SUBJECTS, "mathematics", "topics");

function spec(file: string) {
  const lesson = lessonSchema.parse(JSON.parse(readFileSync(path.join(TOPICS, `${file}.lesson.json`), "utf8")));
  const built = buildSpec({ id: lesson.subtopicId, name: lesson.title, objectives: [] }, lesson, "a JSS1 student", false);
  if (!built) throw new Error(`${file} has no teachBack`);
  return built;
}

const mark = (file: string, answer: string) => applyErrors(quickCheck(spec(file), answer));

const CASES: Array<{ file: string; good: string; thin: string; wrong: string }> = [
  {
    file: "algebra/linear-equations",
    good: "To solve 3x + 5 = 20 you use inverse operations. Whatever you do to one side you do to both sides so it stays balanced. Subtract 5 first so 3x = 15, then divide by 3 to get x alone, x = 5. If x is on both sides, collect the x terms on one side and the numbers on the other. Check by substituting 5 back: 3(5) + 5 = 20.",
    thin: "You find x. The answer is 5.",
    wrong: "I divide only the x term by 3, and I only change one side.",
  },
  {
    file: "algebra/quadratic-equations",
    good: "A quadratic looks like ax^2 + bx + c = 0 and it has two roots. First make one side zero. Factorise, then by the zero product rule set each bracket equal to zero. If it will not factorise, use the quadratic formula with a, b and c. The discriminant b^2 - 4ac tells you the nature of the roots: positive gives two roots, zero gives equal roots, negative gives no real roots.",
    thin: "You solve it and get x.",
    wrong: "The discriminant is b squared plus 4ac and a quadratic has only one root.",
  },
  {
    file: "geometry/circle-theorems",
    good: "The angle at the centre is twice the angle at the circumference. The angle in a semicircle is 90 degrees because it stands on a diameter. Angles in the same segment are equal. In a cyclic quadrilateral opposite angles add up to 180. A tangent is perpendicular to the radius at the point of contact. Two radii are equal so the triangle is isosceles.",
    thin: "Circles have angles in them.",
    wrong: "The angle at the centre is half the angle at the circumference, and opposite angles add to 360.",
  },
  {
    file: "indices-and-logarithms/logarithms",
    good: "A logarithm is the power to which the base must be raised, so log_2 8 = 3 is the same as 2^3 = 8 in index form. If no base is written it is base 10. Adding logs means multiplying the numbers and subtracting logs means dividing. The power law says log m^k = k log m, so bring the power down. log 1 = 0 and the log of the base is 1. In a log equation, reject any answer that gives the log of a negative number.",
    thin: "Logs are on the calculator.",
    wrong: "log(m+n) = log m + log n and log of 1 is 1.",
  },
  {
    file: "statistics/measures-of-central-tendency",
    good: "The mean is the sum of all the values divided by the number of values. The median is the middle value after you arrange in order; if there is an even number, take the average of the two middle values. The mode is the value that occurs most often. For grouped data use the class midpoint as x and find sum fx divided by sum f.",
    thin: "It is about averages.",
    wrong: "For grouped data use the upper limit of each class.",
  },
  {
    file: "trigonometry/trigonometric-ratios",
    good: "The hypotenuse is the longest side, opposite the right angle. The opposite and adjacent are named relative to the angle you are using. SOHCAHTOA: sin is opposite over hypotenuse, cos is adjacent over hypotenuse, tan is opposite over adjacent. To find an angle use the inverse, like tan^-1 on the calculator. Angles of elevation and depression are measured from the horizontal.",
    thin: "Triangles have three sides.",
    wrong: "Sine is adjacent over hypotenuse, and elevation is measured from the vertical.",
  },
];

describe.each(CASES)("pilot teach-back: $file", ({ file, good, thin, wrong }) => {
  it("has 3 to 6 key points, each with a follow-up question", () => {
    const s = spec(file);
    expect(s.points.length).toBeGreaterThanOrEqual(3);
    expect(s.points.length).toBeLessThanOrEqual(6);
    expect(s.points.every((p) => p.ask?.endsWith("?"))).toBe(true);
  });

  it("gives a good explanation the badge-level coverage with no errors flagged", () => {
    const m = mark(file, good);
    expect(m.incorrect).toEqual([]);
    expect(coverage(m.points)).toBeGreaterThanOrEqual(80);
  });

  it("does not reward a thin answer", () => {
    expect(coverage(mark(file, thin).points)).toBeLessThan(40);
  });

  it("catches the classic mistakes", () => {
    expect(mark(file, wrong).incorrect.length).toBeGreaterThan(0);
  });
});

/**
 * Every lesson in every subject that has a `teachBack` block, whoever wrote it: its own key points, read back as an answer, must
 * score 100% on the quick check and flag none of its own common errors, and no error may fire on the lesson's
 * own wording (a student quoting the lesson must never be told they are wrong).
 */
function lessonFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...lessonFiles(full));
    else if (entry.name.endsWith(".lesson.json")) out.push(full);
  }
  return out;
}

const WRITTEN = lessonFiles(SUBJECTS)
  .map((file) => ({ file, lesson: lessonSchema.parse(JSON.parse(readFileSync(file, "utf8"))) }))
  .filter(({ lesson }) => lesson.teachBack);

describe.each(WRITTEN.map(({ file, lesson }) => ({ name: path.relative(SUBJECTS, file), lesson })))("teach-back key points: $name", ({ lesson }) => {
  const built = buildSpec({ id: lesson.subtopicId, name: lesson.title, objectives: [] }, lesson, "a JSS1 student", false)!;

  it("reads its own key points back at 100% with no error flagged", () => {
    const answer = built.points.map((p) => p.text).join(" ");
    const m = applyErrors(quickCheck(built, answer));
    expect(m.points.filter((p) => p.status !== "covered").map((p) => p.id)).toEqual([]);
    expect(m.incorrect).toEqual([]);
  });

  it("never flags the lesson's own wording as an error", () => {
    expect(quickCheck(built, lessonText(lesson)).incorrect).toEqual([]);
  });

  it("never flags its own corrections or follow-up questions as errors", () => {
    const corrections = built.errors.map((e) => e.correction).join(" ");
    const asks = built.points.map((p) => p.ask ?? "").join(" ");
    expect(quickCheck(built, `${corrections} ${asks}`).incorrect).toEqual([]);
  });
});
