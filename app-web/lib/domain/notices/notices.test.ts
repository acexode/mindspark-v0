import { describe, expect, it } from "vitest";
import { audienceWords, isFor, noticesFor, openedWords, split, type Reader } from "./audience";
import type { NoticeAudience } from "./types";
import { MAX_BODY, MAX_TITLE, tidyBody, tidyTitle, wordErrors } from "./words";

const student: Reader = { as: "student", classId: "gold" };
const parent: Reader = { as: "parent", classIds: ["blue", "gold"] };
const staff: Reader = { as: "staff" };
const who = (audience: NoticeAudience) => [student, parent, staff].map((r) => isFor(audience, r));

describe("who a notice is for", () => {
  it("each choice reaches exactly the people it names", () => {
    expect(who({ who: "students-and-parents", classIds: [] })).toEqual([true, true, false]);
    expect(who({ who: "students", classIds: [] })).toEqual([true, false, false]);
    expect(who({ who: "parents", classIds: [] })).toEqual([false, true, false]);
    expect(who({ who: "staff", classIds: [] })).toEqual([false, false, true]);
  });
  it("some classes: only those in them, and parents of any child in them", () => {
    expect(who({ who: "students-and-parents", classIds: ["blue"] })).toEqual([false, true, false]);
    expect(who({ who: "students-and-parents", classIds: ["gold", "red"] })).toEqual([true, true, false]);
    expect(who({ who: "students-and-parents", classIds: ["red"] })).toEqual([false, false, false]);
  });
  it("someone in no class gets only what is for the whole school; a parent with no child here gets nothing", () => {
    expect(isFor({ who: "students", classIds: [] }, { as: "student", classId: null })).toBe(true);
    expect(isFor({ who: "students", classIds: ["gold"] }, { as: "student", classId: null })).toBe(false);
    expect(isFor({ who: "parents", classIds: [] }, { as: "parent", classIds: [] })).toBe(false);
  });
  it("gives each once, newest first, and none taken back", () => {
    const n = (id: string, createdAt: string, extra: object = {}) => ({ id, createdAt, withdrawnAt: null as string | null, audience: { who: "parents", classIds: [] } as NoticeAudience, ...extra });
    const list = noticesFor([n("old", "2026-10-01"), n("new", "2026-10-03"), n("gone", "2026-10-04", { withdrawnAt: "2026-10-05" }), n("staff", "2026-10-05", { audience: { who: "staff", classIds: [] } })], [parent]);
    expect(list.map((x) => x.id)).toEqual(["new", "old"]);
    expect(noticesFor([n("a", "2026-10-01")], [])).toEqual([]);
  });
  it("says it in words, in the school's own order", () => {
    const names = new Map([["a", "JSS1"], ["b", "JSS2"], ["c", "JSS3"], ["d", "SS1"], ["e", "SS2"]]);
    expect(audienceWords({ who: "staff", classIds: [] }, names)).toBe("All staff");
    expect(audienceWords({ who: "parents", classIds: [] }, names)).toBe("Parents, whole school");
    expect(audienceWords({ who: "parents", classIds: ["b", "a"] }, names)).toBe("Parents of JSS1 and JSS2");
    expect(audienceWords({ who: "students", classIds: ["a", "b", "c", "d", "e"] }, names)).toBe("Students in JSS1, JSS2, JSS3 and 2 more classes");
  });
});

describe("the words", () => {
  it("keeps line breaks, and drops what would hide or turn text round", () => {
    expect(tidyBody("  Dear parents,\r\n\r\n\r\n\r\nSchool closes\u202E early.  \n\u0007Thank you ")).toBe("Dear parents,\n\nSchool closes early.\nThank you");
    expect(tidyTitle(" Closing\n day ")).toBe("Closing day");
    expect(tidyBody(null)).toBe("");
    expect(tidyBody("Ìdánwò bẹ̀rẹ̀ 👋🏽")).toBe("Ìdánwò bẹ̀rẹ̀ 👋🏽");
  });
  it("has limits, and says how far over", () => {
    expect(wordErrors({ title: "Closing day", body: "School closes on Friday." })).toEqual({});
    expect(wordErrors({ title: "", body: "" })).toMatchObject({ title: expect.any(String), body: expect.any(String) });
    expect(wordErrors({ title: "x".repeat(MAX_TITLE + 4), body: "y".repeat(MAX_BODY + 1) })).toMatchObject({ title: expect.stringContaining("4 characters"), body: expect.stringContaining("1 character") });
  });
});

it("a new one stays in front until it is read, for a month; a read one for a week", () => {
  const now = Date.parse("2026-10-31T08:00:00Z");
  const n = (id: string, at: string, isNew: boolean) => ({ id, at, isNew });
  const out = split([n("a", "2026-10-30T08:00:00Z", false), n("b", "2026-10-10T08:00:00Z", true), n("c", "2026-10-10T08:00:00Z", false), n("d", "2026-09-01T08:00:00Z", true)], now);
  expect([out.now.map((x) => x.id), out.earlier.map((x) => x.id)]).toEqual([["a", "b"], ["c", "d"]]);
});

it("never counts so few that the count is a name", () => {
  expect([openedWords(1, 2), openedWords(0, 0), openedWords(0, 40), openedWords(12, 40), openedWords(44, 40)]).toEqual(["Too few people to count", "Nobody can open it yet", "Nobody has opened it yet, of 40", "12 of 40 have opened it", "40 of 40 have opened it"]);
});
