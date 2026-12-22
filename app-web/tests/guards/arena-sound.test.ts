import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import book from "@/features/arena-sound/cues.json";
import { WORLD_IDS } from "@/lib/domain/arena-live/types";

/** Every sound the Arena asks for by name must have been recorded, or that moment is silent and nobody notices. */
const effects = book.effects as unknown as Record<string, Record<string, [number, number]>>;
const music = book.music as Record<string, { loop: number; layers: string[] }>;
const WORLDS = [...WORLD_IDS, "blackout"];
const file = (name: string) => path.join(process.cwd(), "public/sounds/arena", `${name}.mp3`);

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return /\.tsx?$/.test(name) ? [readFileSync(full, "utf-8")] : [];
  });
}
const asked = (text: string[]) => new Set(text.flatMap((t) => [...t.matchAll(/\bcue\(([^,){]*)/g)].flatMap((m) => [...m[1]!.matchAll(/"([\w-]+)"/g)].map((q) => q[1]!))));

describe("the Arena's sounds", () => {
  it("has music in layers and a set of effects for every world", () => {
    for (const world of WORLDS) {
      expect(music[world]?.layers, world).toEqual(["calm", "drive", "full"]);
      for (const layer of music[world]!.layers) expect(existsSync(file(`${world}-${layer}`)), `${world}-${layer}`).toBe(true);
      expect(existsSync(file(`${world}-fx`)), world).toBe(true);
      for (const cue of ["won", "lost", "place"]) expect(effects[world]?.[cue], `${world} ${cue}`).toBeDefined();
    }
    expect(existsSync(file("hall-calm")) && existsSync(file("arena-fx"))).toBe(true);
  });

  it("has recorded every sound a world asks for", () => {
    for (const world of WORLD_IDS) {
      const names = asked(sources(path.join(process.cwd(), "features/arena-live/worlds", world)));
      expect(names.size, world).toBeGreaterThan(3);
      expect([...names].filter((n) => !effects[world]?.[n] && !effects.arena?.[n]), world).toEqual([]);
    }
    const battle = asked(sources(path.join(process.cwd(), "features/arena/battle")));
    expect([...battle].filter((n) => !effects.blackout?.[n] && !effects.arena?.[n])).toEqual([]);
    const shared = asked(sources(path.join(process.cwd(), "features/arena-live/room")));
    expect([...shared].filter((n) => !effects.arena?.[n])).toEqual([]);
    for (let i = 1; i <= 6; i++) expect(effects.arena?.[`right${i}`]).toBeDefined();
  });
});
