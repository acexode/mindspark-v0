import { describe, expect, it } from "vitest";
import { confirmPath, invitePath, isForAdults, packInvite, readInvite, showInviteCode, unpackInvite } from "./invite";

describe("invitations", () => {
  it("tidies a code and leads to the page that asks", () => {
    const klass = readInvite("class", "khm-4r7")!;
    expect(klass).toEqual({ kind: "class", code: "KHM4R7" });
    expect(invitePath(klass)).toBe("/join/class/KHM4R7");
    expect(confirmPath(klass)).toBe("/classes/join?code=KHM4R7");
    expect(showInviteCode(klass)).toBe("KHM 4R7");
    const room = readInvite("room", "abc34")!;
    expect(invitePath(room)).toBe("/join/room/ABC34");
    expect(confirmPath(room)).toBe("/arena/live/ABC34");
  });

  it("has a page for each one-use code: a school's staff, a student's place, a child's parent", () => {
    const code = "KHM4R7WXYF";
    for (const [kind, page] of [["staff", "/invited/staff"], ["family", "/invited/family"], ["school", "/my-school/join"]] as const) {
      const invite = readInvite(kind, "khm4r-7wxyf")!;
      expect(confirmPath(invite)).toBe(`${page}?code=${code}`);
      expect(isForAdults(invite)).toBe(kind !== "school");
      expect(unpackInvite(packInvite(invite))).toEqual(invite);
    }
  });

  it("refuses anything that is not one of ours, so a link can never lead elsewhere", () => {
    for (const [kind, code] of [["class", "https://x.y"], ["class", "../home"], ["room", "ABC"], ["admin", "KHM4R7"], ["room", "KHM4R7"]]) expect(readInvite(kind!, code!)).toBeNull();
  });

  it("comes back from the cookie as it went in, and ignores a tampered one", () => {
    const invite = { kind: "class", code: "KHM4R7" } as const;
    expect(unpackInvite(packInvite(invite))).toEqual(invite);
    for (const value of [null, "", "class", "class.", "class./home", "home.KHM4R7", "class.KHM4R7.x"]) expect(unpackInvite(value)).toBeNull();
  });
});
