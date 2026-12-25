import { describe, expect, it } from "vitest";
import { addressOf, nameFromSlug, readAddress, type OfflinePlace } from "./address";

describe("reading an address with no connection", () => {
  it.each<[string, string, OfflinePlace]>([
    ["/library/maths", "", { kind: "subject", subject: "maths" }],
    ["/library/maths/sums", "", { kind: "topic", subject: "maths", topic: "sums" }],
    ["/learn/maths/sums/adding", "", { kind: "lesson", subject: "maths", topic: "sums", lesson: "adding" }],
    ["/practice/maths/sums", "", { kind: "practice", subject: "maths", topic: "sums", lesson: null }],
    ["/practice/maths/sums", "?subtopic=adding", { kind: "practice", subject: "maths", topic: "sums", lesson: "adding" }],
    ["/revise/maths/sums", "", { kind: "revise", subject: "maths", topic: "sums" }],
  ])("%s%s", (path, search, place) => {
    expect(readAddress(path, search)).toEqual(place);
    // And back again, so a reload and a shared link still work.
    expect(addressOf(place)).toBe(path + search);
  });

  it("gives the lesson for a page that hangs from it", () => {
    expect(readAddress("/learn/maths/sums/adding/teach-back")).toMatchObject({ kind: "lesson", lesson: "adding" });
  });

  it("says what needs a connection, and says nothing of a page it has no name for", () => {
    expect(readAddress("/tutor")).toEqual({ kind: "home", needs: "The tutor" });
    expect(readAddress("/home")).toEqual({ kind: "home", needs: null });
    expect(readAddress("/constructor")).toEqual({ kind: "home", needs: null });
    expect(readAddress("/offline")).toEqual({ kind: "home", needs: null });
  });

  it("does not trust an odd address", () => {
    expect(readAddress("/learn/<b>/x/y")).toEqual({ kind: "home", needs: null });
    expect(readAddress("/practice/maths/sums", "?subtopic=../../x")).toMatchObject({ lesson: null });
  });

  it("makes a name of a slug", () => expect(nameFromSlug("linear-motion")).toBe("Linear motion"));
});
