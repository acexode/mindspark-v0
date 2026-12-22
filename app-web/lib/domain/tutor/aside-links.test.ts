import { describe, expect, it } from "vitest";
import { decodeAsideLinks, encodeAsideLinks, freshLinks, saysStuck, type TutorAsideLink } from "./aside-links";

describe("saysStuck", () => {
  it.each([
    "I'm stuck on this",
    "I don't understand quadratic equations",
    "i dont get it at all",
    "I no understand this topic",
    "I am so confused",
    "This is too hard",
    "Honestly I have no idea what to do",
    "It makes no sense to me",
    "I can’t follow the second step",
  ])("hears %s", (message) => {
    expect(saysStuck(message)).toBe(true);
  });

  it.each(["What is the quadratic formula?", "Explain factorisation with an example", "Is my answer right?", "", undefined])("not %s", (message) => {
    expect(saysStuck(message)).toBe(false);
  });
});

describe("aside link header", () => {
  const links: TutorAsideLink[] = [
    { kind: "stuck", title: "Why am I stuck on Quadratic equations?", detail: "Start with Factorisation (34%)", href: "/learn/mathematics/algebra/quadratic-equations/stuck" },
    { kind: "example", title: "Worked example: Solving by factorising", href: "/learn/mathematics/algebra/quadratic-equations/examples/we01" },
  ];

  it("round-trips through a header value", () => {
    expect(decodeAsideLinks(encodeAsideLinks(links))).toEqual(links);
  });

  it("drops links that leave the app or are not links at all", () => {
    const bad = encodeURIComponent(JSON.stringify([{ kind: "stuck", title: "x", href: "https://example.com" }, { kind: "other", title: "x", href: "/a" }, links[0]]));
    expect(decodeAsideLinks(bad)).toEqual([links[0]]);
    expect(decodeAsideLinks("%%%")).toEqual([]);
    expect(decodeAsideLinks(null)).toEqual([]);
  });

  it("does not repeat a link shown earlier in the conversation", () => {
    expect(freshLinks(links, new Set([links[1]!.href]))).toEqual([links[0]]);
  });
});
