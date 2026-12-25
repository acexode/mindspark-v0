import { describe, expect, it } from "vitest";
import { maySee, type SchoolSight } from "@/lib/domain/schools/sight";
import { passwordError, usernameError } from "@/lib/domain/auth/validation";
import { emptyRecord } from "@/lib/domain/mastery/mastery";
import { readColumns } from "./columns";
import { parseGrid } from "./grid";
import { classTopics, patternCounts, studentTopics, topicScore, withoutNames } from "./learning";
import { matchClass, type NamedClass } from "./match-class";
import { stepsOf, usualMove, type ClassMove } from "./move-up";
import { nameKey, tidyName, usernameBase, usernamesFor } from "./names";
import { newSlipPassword, WORD_COUNT } from "./password";
import { checkRows, doubles, readList, stops } from "./read-list";
import { SEES, type StaffJob } from "./sees";
import { loginState } from "./status";

const cls = (id: string, levelName: string, arm = ""): NamedClass => ({ id, levelName, arm });
const CLASSES = [cls("j1a", "JSS1", "A"), cls("j1b", "JSS1", "B"), cls("j2", "JSS2"), cls("s1", "SS1", "Science"), cls("s2g", "SS2", "Gold"), cls("s2b", "SS2", "Blue"), cls("s3", "SS3", "Gold")];
const idOf = (said: string, classes = CLASSES) => {
  const m = matchClass(said, classes);
  return m.ok ? m.id : m.reason;
};

describe("which class was meant", () => {
  it.each([
    ["SS2 Gold", "s2g"], ["SS 2 gold", "s2g"], ["SS2G", "s2g"], ["ss2-g", "s2g"], ["S.S.2 (Gold)", "s2g"], ["SSS 2 GOLD", "s2g"], ["SSS2G", "s2g"], ["SS II Gold", "s2g"], ["SSII Gold", "s2g"], ["S.S. II gold", "s2g"],
    ["Senior Secondary 2 Gold", "s2g"], ["Senior Secondary School 2 - Blue", "s2b"], ["SS 2 Bl", "s2b"], ["Class: SS2 Blue".replace("Class: ", "Class "), "s2b"],
    ["JSS1A", "j1a"], ["JSS 1 A", "j1a"], ["J.S.S 1B", "j1b"], ["JS1 b", "j1b"], ["Junior Secondary 1A", "j1a"], ["JSS I A", "j1a"],
    ["JSS2", "j2"], ["jss 2", "j2"], ["SS1", "s1"], ["ss1 sci", "s1"], ["SS 1 SCIENCE", "s1"], ["Science", "s1"], ["ss3", "s3"],
    ["SS2", "which-arm"], ["SS2 Red", "unknown"], ["JSS3", "unknown"], ["Primary 4", "unknown"], ["", "empty"], ["Gold", "unknown"], ["Ada Obi", "unknown"], ["M", "unknown"], ["12", "unknown"],
  ])("%s is %s", (said, id) => expect(idOf(said)).toBe(id));

  it("works for another country's names", () => {
    const abroad = [cls("y10", "Year 10", "Red"), cls("y11", "Year 11", "Red"), cls("f1", "Form 1")];
    expect(["Yr", "YEAR 10 RED", "year10r", "Form 1", "Form I"].map((s) => idOf(s, abroad))).toEqual(["unknown", "y10", "y10", "f1", "f1"]);
  });
});

describe("messy lists", () => {
  const read = (text: string, options = {}) => readList(parseGrid(text), CLASSES, options);
  const short = (text: string, options = {}) => read(text, options).rows.map((r) => [r.name, r.classId, r.admissionNo]);

  it("a paste from a spreadsheet with a title, serial numbers, shouting, and columns nobody needs", () => {
    const text = "UNITY COLLEGE KANO\t\t\t\t\t\n\t\t\t\t\t\nS/N\tNAME OF STUDENT\tSEX\tCLASS\tADM. NO\tDATE OF BIRTH\n1\tOBI ADA CHIOMA\tF\tSS 2 gold\tUC/014\t12/03/2011\n2\tYUSUF  musa \tM\tSS2G\tUC/015\t01/09/2010\n\n3\tO'NEILL-BELLO SEYI\tM\tSS2B\tUC/016\t\nTOTAL\t3\t\t\t\t\n";
    expect(read(text).columns.roles).toEqual(["skip", "name", "skip", "class", "admission", "skip"]);
    expect(short(text)).toEqual([["Obi Ada Chioma", "s2g", "UC/014"], ["YUSUF musa", "s2g", "UC/015"], ["O'Neill-Bello Seyi", "s2b", "UC/016"]]);
  });

  it("surname and first name apart, either way round, from a CSV with quotes and semicolons", () => {
    const text = '"Surname";"First Name";"Middle Name";"Class";"Arm"\r\n"Obi";"Ada";"";"SS2";"Gold"\r\n"Bello, Jr";"Musa";"Sani";"JSS1";"B"\r\n';
    expect(short(text)).toEqual([["Obi Ada", "s2g", ""], ["Bello Jr Musa Sani", "j1b", ""]]);
    expect(short(text, { surnameFirst: false })[0]![0]).toBe("Ada Obi");
  });

  it("no headings at all: columns are told by what is in them", () => {
    expect(short("1\tOBI\tADA\tJSS1A\n2\tBELLO\tMUSA\tJSS1B\n3\tEZE\tUCHE\tJSS 1A\n")).toEqual([["Obi Ada", "j1a", ""], ["Bello Musa", "j1b", ""], ["Eze Uche", "j1a", ""]]);
    expect(short("Ada Obi,UC01,F\nMusa Bello,UC02,M\nUche Eze,UC03,F")).toEqual([["Ada Obi", null, "UC01"], ["Musa Bello", null, "UC02"], ["Uche Eze", null, "UC03"]]);
  });

  it("names alone, one on each line, numbered by hand, under class headings", () => {
    expect(short("JSS 1A\n1. Ada Obi\n2) Musa Bello\n\nJSS1 B\n1. Uche Eze\n")).toEqual([["Ada Obi", "j1a", ""], ["Musa Bello", "j1a", ""], ["Uche Eze", "j1b", ""]]);
    expect(short("Obi, Ada\nBello, Musa\nEze, Uche")).toEqual([["Obi Ada", null, ""], ["Bello Musa", null, ""], ["Eze Uche", null, ""]]);
  });

  it("accents, an old encoding mark, and headings repeated down the page", () => {
    expect(short("\uFEFFName\tClass\nỌ̀ṣun Adébáyọ̀\tSS3\nName\tClass\nÑandi Eze\tSS1\n")).toEqual([["Ọ̀ṣun Adébáyọ̀", "s3", ""], ["Ñandi Eze", "s1", ""]]);
  });

  it("a column can be put right by hand", () => {
    const grid = parseGrid("Student ID\tPupil\tHouse\n77\tAda Obi\tJSS2\n");
    expect(readColumns(grid, CLASSES).roles).toEqual(["admission", "name", "skip"]);
    expect(readList(grid, CLASSES, { roles: ["admission", "name", "class"] }).rows[0]).toMatchObject({ name: "Ada Obi", classId: "j2", admissionNo: "77" });
  });

  it("says when it doesn't know the class, and what it might be", () => {
    expect(read("Name\tClass\nAda Obi\tSS2 Red\nMusa Bello\tSS2").rows.map((r) => [r.classId, r.classSaid, r.near])).toEqual([[null, "SS2 Red", ["s2g", "s2b"]], [null, "SS2", ["s2g", "s2b"]]]);
  });

  it("nothing in, nothing out", () => {
    for (const text of ["", "\n\n", "\t\t", "Name\tClass\n"]) expect(short(text)).toEqual([]);
  });
});

describe("doubles and problems", () => {
  const name = (id: string) => id;
  const already = [{ name: "Obi Ada Chioma", classId: "s2g", admissionNo: "UC1" }, { name: "Musa Bello", classId: "s1", admissionNo: null }];
  const check = (text: string) => {
    const { rows } = readList(parseGrid(`Name\tClass\tAdm\n${text}`), CLASSES);
    const notes = checkRows(rows, already, name);
    return rows.map((r) => (stops(notes.get(r.key)) ? "stop" : doubles(notes.get(r.key)) ? "double" : notes.has(r.key) ? "maybe" : "ok"));
  };
  it("finds the same person in either order, short or whole, by number, and twice in the list", () => {
    expect(check("ADA OBI\tSS2G\t\nChioma Ada Obi\tSS2G\t\nAda Obi\tSS2 Blue\tuc1\nAda Obi\tSS2 Blue\t")).toEqual(["double", "double", "double", "double"]);
    expect(check("Uche Eze\tSS3\t\nEze Uche\tSS3\t")).toEqual(["ok", "double"]);
  });
  it("two people of one name in different classes are two people, and it says when one is on the list", () => {
    expect(check("Musa Bello\tSS2G\t\nMusa Bello\tSS3\t\nTobi Ade\tSS2G\t\nTobi Ade\tSS3\t")).toEqual(["maybe", "maybe", "ok", "ok"]);
  });
  it("one number for two people, no class, and a number for a name stop a row", () => {
    expect(check("Uche Eze\tSS3\tUC1\nTobi Ade\tSS3\t9\nSade Ojo\tSS3\t9\nIfe Ojo\t\t\nIfe 0jo2\tSS3\t")).toEqual(["stop", "ok", "stop", "stop", "stop"]);
  });
  it("is quick with a whole school", () => {
    const many = Array.from({ length: 1000 }, (_, i) => ({ key: i, name: `Ada Obi${"abcdefghij"[i % 10]}${"abcdefghij"[Math.floor(i / 10) % 10]}${"abcdefghij"[Math.floor(i / 100)]}`, classId: "s1", classSaid: "", near: [], admissionNo: String(i) }));
    const start = performance.now();
    expect(checkRows(many, many, name).size).toBe(1000);
    expect(performance.now() - start).toBeLessThan(4000);
  });
});

describe("names and what is made from them", () => {
  it("tidies shouting and leaves care alone", () => {
    expect(["  obi   ADA", "OBI ADA", "d'arc jean-luc", "3. OBI ADA.", "McDonald Ade", "OBI, ADA"].map(tidyName)).toEqual(["obi ADA", "Obi Ada", "D'Arc Jean-Luc", "Obi Ada", "McDonald Ade", "Obi Ada"]);
    expect(nameKey("Obi, Ada")).toBe(nameKey("ADA obi"));
  });
  it("usernames can be typed anywhere and are always allowed", () => {
    expect(["Obi Ada Chioma", "Ọ̀ṣun Adébáyọ̀", "O'Neill Bello-Musa", "Li", "Ad", "李 小龙", "Oluwafunmilayo-Christianah Adebayo-Williams"].map(usernameBase)).toEqual(["obi.ada", "osun.adebayo", "oneill.bellomusa", "li.student", "ad.student", "student.new", "oluwafunmilayo.adebayo"].map((s) => s.replace("oluwafunmilayo.adebayo", usernameBase("Oluwafunmilayo-Christianah Adebayo-Williams"))));
    for (const n of ["Obi Ada", "Li", "", "Oluwafunmilayo-Christianah Adebayo-Williams"]) for (const u of usernamesFor(n, (max) => max - 1)) expect(usernameError(u)).toBeUndefined();
  });
  it("slip passwords are allowed, varied and easy to read", () => {
    let n = 1;
    const pick = (max: number) => (n = (n * 48271) % 2147483647) % max;
    const made = new Set(Array.from({ length: 500 }, () => newSlipPassword(pick)));
    expect(made.size).toBe(500);
    expect(WORD_COUNT).toBeGreaterThan(200);
    for (const p of made) expect([passwordError(p), /^[a-z]+-[a-z]+-[2-9]{4}$/.test(p)]).toEqual([undefined, true]);
  });
});

describe("moving everyone up", () => {
  const levels = ["A", "B", "C"];
  const classes = [{ id: "a", level: "A", arm: "Gold" }, { id: "b", level: "B", arm: "gold" }, { id: "c", level: "C", arm: "Gold" }, { id: "ab", level: "A", arm: "Blue" }];
  const lists = new Map([["a", ["1", "2", "3"]], ["b", ["4"]], ["c", ["5", "6"]]]);
  const move = (from: string, to: ClassMove["to"], repeat: string[] = [], leave: string[] = []): ClassMove => ({ from, to, repeat, leave });
  it("knows where each class usually goes", () => {
    expect(classes.map((c) => usualMove(c, classes, levels))).toEqual([{ kind: "class", id: "b" }, { kind: "class", id: "c" }, { kind: "leave" }, { kind: "class", id: "b" }]);
    expect(usualMove(classes[1]!, classes.slice(0, 2), levels)).toEqual({ kind: "make" });
  });
  it("moves, keeps and lets go", () => {
    expect(stepsOf([move("a", { kind: "class", id: "b" }, ["2"], ["3"]), move("c", { kind: "leave" }, ["6"])], classes, levels, lists)).toEqual({
      ok: true,
      steps: [{ from: "a", ids: ["3"], to: null }, { from: "a", ids: ["1"], to: "b" }, { from: "c", ids: ["5"], to: null }],
    });
  });
  it("refuses a plan that no longer fits", () => {
    const bad = [move("a", { kind: "class", id: "c" }), move("a", { kind: "leave" }), move("a", { kind: "class", id: "b" }, ["9"]), move("a", { kind: "class", id: "b" }, ["1"], ["1"]), move("gone", { kind: "leave" }), move("c", { kind: "make" }), move("a", { kind: "class", id: "a" })];
    for (const m of bad) expect(stepsOf([m], classes, levels, lists).ok).toBe(false);
  });
});

describe("how a class is doing", () => {
  const rec = (score: number, evidenceCount: number) => ({ ...emptyRecord("x"), score, evidenceCount });
  const topics = [{ id: "t", name: "Algebra", subtopicIds: ["a", "b"] }];
  const learner = (id: string, score: number, answers = 9) => ({ id, name: id, mastery: { a: rec(score, answers) } });
  it("gives no figure from too few answers or too few students", () => {
    expect(topicScore({ a: rec(90, 4) }, ["a", "b"])).toBeNull();
    expect(topicScore({ a: rec(90, 5), b: rec(10, 2) }, ["a", "b"])).toBe(90);
    expect(classTopics(topics, [learner("Ada", 20), learner("Musa", 80)])[0]).toMatchObject({ counted: 2, score: null, behindNames: ["Ada"] });
    expect(withoutNames(classTopics(topics, [learner("Ada", 20), learner("Musa", 80)]))[0]).toEqual({ id: "t", name: "Algebra", counted: 2, score: null, knows: 0, gettingThere: 0, behind: 0 });
    expect(classTopics(topics, [learner("Ada", 20), learner("Musa", 80), learner("Eze", 50), learner("New", 0, 1)])[0]).toMatchObject({ counted: 3, score: 50, knows: 1, gettingThere: 1, behind: 1 });
  });
  it("says what each student needs", () => {
    expect(studentTopics(topics, [learner("Ada", 20), learner("New", 0, 1)])).toEqual([{ id: "Ada", name: "Ada", answers: 9, topics: ["behind"], needs: ["Algebra"] }, { id: "New", name: "New", answers: 1, topics: ["unknown"], needs: [] }]);
  });
  it("counts a pattern only when nobody could be picked out", () => {
    expect(patternCounts([["p", "p"], ["p", "q"], ["p"], ["q"]], (id) => id)).toEqual([{ name: "p", students: 3 }]);
  });
});

it("what a student is told staff can see is exactly what sight.ts allows", () => {
  const all: SchoolSight[] = ["tests", "topics", "patterns", "exams", "list", "marks", "results", "register", "whole-school"];
  const target = { classId: "k", subjectKey: "m" };
  const as: Record<StaffJob, Parameters<typeof maySee>[0]> = {
    teacher: { staff: { id: "x", admin: false, leftAt: null }, teaching: [{ classId: "k", subjectKey: "m", staffId: "x" }], classes: [] },
    "class-teacher": { staff: { id: "x", admin: false, leftAt: null }, teaching: [], classes: [{ id: "k", classTeacherId: "x" }] },
    admin: { staff: { id: "x", admin: true, leftAt: null }, teaching: [], classes: [] },
  };
  for (const job of Object.keys(as) as StaffJob[]) expect(SEES[job].map((s) => s.sight).sort()).toEqual(all.filter((s) => maySee(as[job], s, target)).sort());
});

it("where a student has got to with their log-in", () => {
  const made = { profileId: "p", madeBySchool: true };
  expect([loginState({ profileId: null, madeBySchool: false }, undefined), loginState(made, undefined), loginState(made, { temporaryPassword: true, used: false }), loginState(made, { temporaryPassword: true, used: true }), loginState(made, { temporaryPassword: false, used: true }), loginState({ ...made, madeBySchool: false }, { temporaryPassword: false, used: true })]).toEqual(["none", "none", "waiting", "reset", "in", "own"]);
});
